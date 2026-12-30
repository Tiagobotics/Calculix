-- Servidor dos amigos e das disputas do Cálculo Rápido, para o Supabase.
-- Como usar: Supabase > SQL Editor > colar este ficheiro inteiro > Run.
-- Pode correr-se outra vez depois de uma atualização: não apaga jogadores nem disputas.
--
-- A app nunca mexe nas tabelas. Só pode chamar as funções do fim do ficheiro, e cada uma
-- confirma primeiro quem está a pedir, pelo segredo guardado no telemóvel dessa pessoa.

create schema if not exists jogo;
revoke all on schema jogo from public;

create table if not exists jogo.players (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  name text not null,
  -- Só se guarda o resumo do segredo, para ninguém poder entrar com o que está na tabela.
  secret_hash bytea not null unique,
  xp int not null default 0,
  streak int not null default 0,
  created_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);

-- Uma linha por par de pessoas, sempre com o id menor em `a`.
create table if not exists jogo.friendships (
  a uuid not null references jogo.players on delete cascade,
  b uuid not null references jogo.players on delete cascade,
  asked_by uuid not null,
  accepted boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
create index if not exists friendships_b on jogo.friendships (b);

create table if not exists jogo.duels (
  id uuid primary key default gen_random_uuid(),
  challenger uuid not null references jogo.players on delete cascade,
  opponent uuid not null references jogo.players on delete cascade,
  -- [{"a":36,"b":46,"op":"+"}, …], iguais para os dois.
  problems jsonb not null,
  created_at timestamptz not null default now(),
  check (challenger <> opponent)
);
create index if not exists duels_challenger on jogo.duels (challenger, created_at desc);
create index if not exists duels_opponent on jogo.duels (opponent, created_at desc);

create table if not exists jogo.plays (
  duel uuid not null references jogo.duels on delete cascade,
  player uuid not null references jogo.players on delete cascade,
  started_at timestamptz not null default now(),
  starts int not null default 1,
  finished_at timestamptz,
  correct int,
  ms int,
  primary key (duel, player)
);

-- Sem nenhuma regra de acesso direto: só as funções deste ficheiro chegam às tabelas.
alter table jogo.players enable row level security;
alter table jogo.friendships enable row level security;
alter table jogo.duels enable row level security;
alter table jogo.plays enable row level security;

-- Regras e ajudas ---------------------------------------------------------------------------

create or replace function jogo.me(p_secret text) returns jogo.players
language plpgsql stable set search_path = '' as $$
declare p jogo.players;
begin
  select * into p from jogo.players where secret_hash = sha256(convert_to(coalesce(p_secret, ''), 'UTF8'));
  if p.id is null then raise exception 'sem_conta'; end if;
  return p;
end $$;

create or replace function jogo.clean_name(p_name text) returns text
language plpgsql immutable set search_path = '' as $$
declare n text := trim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
begin
  if char_length(n) not between 2 and 16 then raise exception 'nome_invalido'; end if;
  return n;
end $$;

create or replace function jogo.are_friends(x uuid, y uuid) returns boolean
language sql stable set search_path = '' as $$
  select exists (select 1 from jogo.friendships f where f.a = least(x, y) and f.b = greatest(x, y) and f.accepted)
$$;

-- Uma disputa fica aberta 3 dias.
create or replace function jogo.is_open(d jogo.duels) returns boolean
language sql stable set search_path = '' as $$
  select d.created_at > now() - interval '3 days'
$$;

create or replace function jogo.answer_of(p jsonb) returns int
language sql immutable set search_path = '' as $$
  select case p->>'op'
    when '+' then (p->>'a')::int + (p->>'b')::int
    when '−' then (p->>'a')::int - (p->>'b')::int
    when '×' then (p->>'a')::int * (p->>'b')::int
    when '÷' then (p->>'a')::int / (p->>'b')::int
  end
$$;

-- Tudo o que o separador Amigos mostra a esta pessoa.
create or replace function jogo.home_of(p_me uuid) returns jsonb
language sql stable set search_path = '' as $$
  with friends as (
    select p.*, f.accepted, f.asked_by
    from jogo.friendships f
    join jogo.players p on p.id = case when f.a = p_me then f.b else f.a end
    where p_me in (f.a, f.b)
  ), duels as (
    select d.*, o.id as other, o.name as other_name, jogo.is_open(d) as open,
      m.finished_at as my_end, m.correct as my_correct, m.ms as my_ms,
      t.finished_at as their_end, t.correct as their_correct, t.ms as their_ms
    from jogo.duels d
    join jogo.players o on o.id = case when d.challenger = p_me then d.opponent else d.challenger end
    left join jogo.plays m on m.duel = d.id and m.player = p_me
    left join jogo.plays t on t.duel = d.id and t.player = o.id
    where p_me in (d.challenger, d.opponent)
  ), scored as (
    -- Ganha quem acerta mais contas; com as mesmas certas, ganha quem demorou menos.
    select *, case
      when my_end is null or their_end is null then null
      when my_correct <> their_correct then sign(my_correct - their_correct)
      else sign(their_ms - my_ms) end as outcome
    from duels
  )
  select jsonb_build_object(
    'me', (select jsonb_build_object('name', name, 'code', code) from jogo.players where id = p_me),
    'friends', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', f.id, 'name', f.name, 'xp', f.xp, 'streak', f.streak,
        'wins', (select count(*) from scored s where s.other = f.id and outcome = 1),
        'losses', (select count(*) from scored s where s.other = f.id and outcome = -1)
      ) order by lower(f.name), f.id) from friends f where f.accepted), '[]'),
    'requests', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by lower(name), id)
      from friends where not accepted and asked_by <> p_me), '[]'),
    'sent', coalesce((
      select jsonb_agg(jsonb_build_object('id', id, 'name', name) order by lower(name), id)
      from friends where not accepted and asked_by = p_me), '[]'),
    'duels', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', id, 'friend', other, 'name', other_name, 'open', open, 'total', jsonb_array_length(problems),
        'mine', case when my_end is not null then jsonb_build_object('correct', my_correct, 'ms', my_ms) end,
        'theyPlayed', their_end is not null,
        -- O resultado do outro só aparece depois de esta pessoa jogar.
        'theirs', case when my_end is not null and their_end is not null
          then jsonb_build_object('correct', their_correct, 'ms', their_ms) end
      ) order by created_at desc)
      from (select * from scored
            where my_end is not null or open
            order by created_at desc limit 20) recent), '[]')
  )
$$;

-- O que a app pode chamar --------------------------------------------------------------------

create or replace function public.register(p_secret text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  letters constant text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  bytes bytea;
  new_code text;
  h bytea := sha256(convert_to(coalesce(p_secret, ''), 'UTF8'));
  n text := jogo.clean_name(p_name);
  new_id uuid;
begin
  if char_length(coalesce(p_secret, '')) not between 64 and 200 then raise exception 'segredo_invalido'; end if;
  -- Se a resposta se perdeu no caminho e a app tentar outra vez, a conta é a mesma.
  select id into new_id from jogo.players where secret_hash = h;
  while new_id is null loop
    bytes := uuid_send(gen_random_uuid());
    -- Os bytes 6 e 8 de um uuid não são ao acaso, por isso não entram.
    select string_agg(substr(letters, 1 + get_byte(bytes, i) % length(letters), 1), '') into new_code
    from unnest(array[0, 1, 2, 3, 4, 5]) i;
    insert into jogo.players (code, name, secret_hash) values (new_code, n, h)
    on conflict (code) do nothing returning id into new_id;
  end loop;
  return jogo.home_of(new_id);
end $$;

create or replace function public.home(p_secret text, p_xp int, p_streak int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m jogo.players := jogo.me(p_secret);
begin
  update jogo.players set seen_at = now(),
    xp = least(greatest(coalesce(p_xp, 0), 0), 10000000),
    streak = least(greatest(coalesce(p_streak, 0), 0), 100000)
  where id = m.id;
  return jogo.home_of(m.id);
end $$;

create or replace function public.rename_player(p_secret text, p_name text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m jogo.players := jogo.me(p_secret);
begin
  update jogo.players set name = jogo.clean_name(p_name) where id = m.id;
  return jogo.home_of(m.id);
end $$;

-- Pede amizade pelo código. Se a outra pessoa já tinha pedido, ficam logo amigos.
create or replace function public.add_friend(p_secret text, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m jogo.players := jogo.me(p_secret);
  o uuid;
begin
  select id into o from jogo.players where code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
  if o is null then raise exception 'codigo_desconhecido'; end if;
  if o = m.id then raise exception 'codigo_proprio'; end if;
  if (select count(*) from jogo.friendships where m.id in (a, b)) >= 100 then raise exception 'demasiados_amigos'; end if;
  insert into jogo.friendships as f (a, b, asked_by) values (least(m.id, o), greatest(m.id, o), m.id)
  on conflict (a, b) do update set accepted = f.accepted or f.asked_by <> m.id;
  return jogo.home_of(m.id);
end $$;

create or replace function public.accept_friend(p_secret text, p_player uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m jogo.players := jogo.me(p_secret);
begin
  update jogo.friendships set accepted = true
  where a = least(m.id, p_player) and b = greatest(m.id, p_player) and asked_by = p_player;
  return jogo.home_of(m.id);
end $$;

-- Serve para recusar um pedido, desistir de um pedido e remover um amigo.
create or replace function public.remove_friend(p_secret text, p_player uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare m jogo.players := jogo.me(p_secret);
begin
  delete from jogo.friendships where a = least(m.id, p_player) and b = greatest(m.id, p_player);
  delete from jogo.duels where (challenger = m.id and opponent = p_player) or (challenger = p_player and opponent = m.id);
  return jogo.home_of(m.id);
end $$;

-- Cria uma disputa com 10 contas. Só pode haver uma por acabar entre as mesmas duas pessoas.
create or replace function public.create_duel(p_secret text, p_friend uuid, p_problems jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m jogo.players := jogo.me(p_secret);
  clean jsonb;
  new_id uuid;
begin
  if not jogo.are_friends(m.id, p_friend) then raise exception 'nao_sao_amigos'; end if;
  if jsonb_typeof(p_problems) is distinct from 'array' or jsonb_array_length(p_problems) <> 10 then
    raise exception 'contas_invalidas';
  end if;
  begin
    select jsonb_agg(jsonb_build_object('a', (x->>'a')::int, 'b', (x->>'b')::int, 'op', x->>'op') order by i)
    into clean from jsonb_array_elements(p_problems) with ordinality as t(x, i);
  exception when others then raise exception 'contas_invalidas';
  end;
  if exists (
    select 1 from jsonb_array_elements(clean) x
    where coalesce(not (
      (x->>'a')::int between 1 and 9999 and (x->>'b')::int between 1 and 9999
      and x->>'op' in ('+', '−', '×', '÷')
      and (x->>'op' <> '−' or (x->>'a')::int >= (x->>'b')::int)
      and (x->>'op' <> '÷' or (x->>'a')::int % (x->>'b')::int = 0)
    ), true)
  ) then raise exception 'contas_invalidas'; end if;

  -- Fecha a porta a dois desafios criados ao mesmo tempo pelas duas pessoas.
  perform 1 from jogo.friendships where a = least(m.id, p_friend) and b = greatest(m.id, p_friend) for update;
  if exists (
    select 1 from jogo.duels d
    where least(d.challenger, d.opponent) = least(m.id, p_friend)
      and greatest(d.challenger, d.opponent) = greatest(m.id, p_friend)
      and jogo.is_open(d)
      and (select count(*) from jogo.plays p where p.duel = d.id and p.finished_at is not null) < 2
  ) then raise exception 'disputa_por_acabar'; end if;

  insert into jogo.duels (challenger, opponent, problems) values (m.id, p_friend, clean) returning id into new_id;
  return jsonb_build_object('duel', new_id, 'home', jogo.home_of(m.id));
end $$;

-- Entrega as contas e começa a contar o tempo desta pessoa.
create or replace function public.start_duel(p_secret text, p_duel uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m jogo.players := jogo.me(p_secret);
  d jogo.duels;
begin
  select * into d from jogo.duels where id = p_duel and m.id in (challenger, opponent);
  if d.id is null then raise exception 'disputa_desconhecida'; end if;
  if exists (select 1 from jogo.plays where duel = d.id and player = m.id and finished_at is not null) then
    raise exception 'ja_jogaste';
  end if;
  if not jogo.is_open(d) then raise exception 'disputa_fechada'; end if;
  insert into jogo.plays as p (duel, player) values (d.id, m.id)
  on conflict (duel, player) do update set starts = p.starts + 1;
  return d.problems;
end $$;

-- `p_answers` tem uma resposta por conta, ou null nas que ficaram por responder.
create or replace function public.finish_duel(p_secret text, p_duel uuid, p_answers jsonb, p_ms int) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  m jogo.players := jogo.me(p_secret);
  right_ones int;
begin
  if jsonb_typeof(p_answers) is distinct from 'array' then raise exception 'respostas_invalidas'; end if;
  -- As certas são contadas aqui, e não na app.
  select count(*) into right_ones
  from jogo.duels d, jsonb_array_elements(d.problems) with ordinality as t(x, i)
  where d.id = p_duel and p_answers->>(i::int - 1) = jogo.answer_of(x)::text;

  -- Vale o tempo da app, mas nunca mais do que o que passou mesmo.
  -- Quem saiu e voltou a entrar fica com o tempo todo desde a primeira vez.
  update jogo.plays p set finished_at = now(), correct = right_ones,
    ms = case when starts > 1 or p_ms is null then real_ms
      else least(greatest(p_ms, 0), real_ms) end
  from (select least(extract(epoch from now() - started_at) * 1000, 3600000)::int as real_ms
        from jogo.plays where duel = p_duel and player = m.id) r
  where p.duel = p_duel and p.player = m.id and p.finished_at is null;
  return jogo.home_of(m.id);
end $$;

-- Apaga a conta de jogo, os amigos e as disputas. As lojas exigem que isto exista na app.
create or replace function public.delete_player(p_secret text) returns void
language plpgsql security definer set search_path = '' as $$
declare m jogo.players := jogo.me(p_secret);
begin
  delete from jogo.players where id = m.id;
end $$;

-- Permissões: o acesso da app (`anon`) chega só a estas funções.
revoke all on all functions in schema jogo from public;
do $$
declare f text;
begin
  foreach f in array array[
    'register(text, text)', 'home(text, int, int)', 'rename_player(text, text)',
    'add_friend(text, text)', 'accept_friend(text, uuid)', 'remove_friend(text, uuid)',
    'create_duel(text, uuid, jsonb)', 'start_duel(text, uuid)', 'finish_duel(text, uuid, jsonb, int)',
    'delete_player(text)'
  ] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon', f);
  end loop;
end $$;
notify pgrst, 'reload schema';
