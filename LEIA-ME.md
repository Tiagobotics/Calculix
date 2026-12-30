# Cálculo Rápido (Expo / React Native)

App para treinar cálculo mental, com um caminho de lições curtas e um treino rápido de 60 segundos.

## Como funciona
- **Caminho sem fim:** começa com 8 unidades preparadas, sempre com as operações misturadas: primeiro somar e subtrair, depois entra o vezes e a seguir o dividir. Os milhares são só para somar e subtrair; nas de vezes e dividir nenhum número passa de 100. Depois disso a app cria unidades novas. Cada unidade tem 8 níveis: 7 lições e um desafio no fim.
- **Baú:** a meio de cada unidade, depois da 4.ª lição, há um baú com uma surpresa de 15 a 30 XP. Abrir um baú também conta para a ofensiva.
- **Lições:** 10 contas (12 nos desafios) e 3 vidas. Há quatro tipos: escrever o resultado, descobrir o número que falta, escolher entre quatro e dizer se está certo. As contas falhadas voltam no fim da lição.
- **Tempo limite:** cada conta tem um relógio, de 10 a 35 segundos conforme o trabalho que dá (`secondsFor` em `src/course.ts`). Se o tempo acabar, perdes uma vida e a conta volta no fim. Sair ou mudar de app põe a lição em pausa.
- **Saltar em frente:** quem passa o desafio da unidade onde está segue logo para a próxima. Só dá para saltar uma unidade de cada vez.
- **Estrelas:** 3 sem erros, 2 com um erro, 1 com dois.
- **XP:** 10 por lição, 20 por desafio, +5 sem erros, +5 com média até 5 segundos por conta. A meta diária é 30 XP.
- **Ofensiva:** dias seguidos a praticar. Uma lição ou um treino com pelo menos uma conta certa chega para o dia contar.
- **Treino:** 60 segundos, com o modo Aleatório como principal. Também dá para escolher uma operação e a dificuldade. Vale 1 XP por conta certa, até 20.
- **Mascote:** a Faísca, desenhada em código em `src/components/Mascot.tsx`.
- **Amigos e disputas:** cada pessoa escolhe uma alcunha e recebe um código para enviar aos amigos. Numa disputa os dois fazem as mesmas 10 contas, com uma tentativa em cada, e ganha quem acertar mais. Se empatarem, ganha o mais rápido. Cada um joga quando pode, até 3 dias, e o resultado do outro só aparece depois de jogares.
- As lições, o XP e os recordes ficam no telemóvel. Só os amigos e as disputas passam pelo servidor. **Para os ligar, segue `servidor/LEIA-ME.md`.** Até lá, o separador Amigos deixa jogar contra a Faísca.

A app é a mesma para **Android e iPhone**: o código é um só e serve para os dois.

## 1. Experimentar no telemóvel (Android ou iPhone)
1. No computador, instala o **Node.js LTS**: https://nodejs.org
2. Abre a pasta do projeto no terminal (PowerShell) e corre:
   ```
   npm install
   npx expo start
   ```
3. No telemóvel, instala a app **Expo Go**. Em https://expo.dev/go escolhes **SDK 58** e **Android** ou **iOS**.
4. Lê o código QR que aparece no terminal:
   - **Android:** abre a Expo Go e carrega em "Scan QR code".
   - **iPhone:** usa a câmara normal.

O computador e o telemóvel têm de estar na mesma rede Wi-Fi. Se não der, usa `npx expo start --tunnel`.

### Instalar mesmo a app no Android, sem a Expo Go
Cria uma conta grátis em https://expo.dev e corre:
```
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview
```
No fim aparece um link. Abre-o no telemóvel Android para descarregares e instalares o ficheiro `.apk`. Podes enviar o mesmo link a amigos com Android.

## 2. Publicar na Google Play (Android)
1. Cria uma conta de programador na **Google Play Console** (25 $, paga-se uma vez): https://play.google.com/console/signup
   Tens de ter pelo menos 18 anos, e a Google pode pedir documento de identificação. Também tens de confirmar que tens um telemóvel Android, com a app da Play Console.
2. Na Play Console, cria a app com o nome "Cálculo Rápido".
3. Na pasta do projeto, faz a versão para a loja:
   ```
   npx eas-cli@latest login
   npx eas-cli@latest build -p android --profile production
   ```
   A build é feita na nuvem da Expo e dá um ficheiro `.aab`. Quando perguntar pela chave de assinatura (keystore), deixa a Expo criá-la.
4. Descarrega o `.aab` e carrega-o na Play Console, em **Testes fechados**.
   Mais tarde podes enviar com `npx eas-cli@latest submit -p android`, mas isso pede uma chave de serviço da Google: https://docs.expo.dev/submit/android/
5. Preenche a página da app: descrição, capturas de ecrã, classificação etária, público-alvo, política de privacidade e segurança dos dados. Com os amigos ligados, declara a alcunha, o código, o XP e os resultados das disputas (ver `servidor/LEIA-ME.md`).
6. **Teste obrigatório:** nas contas pessoais criadas depois de 13 de novembro de 2023, a Google exige pelo menos **12 pessoas** inscritas no teste fechado durante **14 dias seguidos**. Junta já amigos e família com Android.
   Regras: https://support.google.com/googleplay/android-developer/answer/14151465
7. Passados os 14 dias, carrega em "Pedir acesso à produção" no painel. A resposta costuma demorar até 7 dias.

## 3. Publicar na App Store (iPhone, sem Mac)
1. Inscreve-te no **Apple Developer Program** (cerca de 99 € por ano): https://developer.apple.com/programs/
2. Na pasta do projeto:
   ```
   npx eas-cli@latest login
   npx eas-cli@latest build -p ios --profile production
   ```
   A build é feita na nuvem da Expo. Pede o teu Apple ID e trata dos certificados sozinha.
3. Envia para a App Store:
   ```
   npx eas-cli@latest submit -p ios
   ```
4. No **App Store Connect** (https://appstoreconnect.apple.com) preenche a página da app: descrição, capturas de ecrã, classificação etária, política de privacidade (com os amigos ligados, a app guarda a alcunha, o código, o XP e as disputas) e envia para revisão.

## Antes de publicar
No `app.json`, o identificador da app é `com.tiago.calculorapido`, igual para Android (`package`) e iPhone (`bundleIdentifier`). Se o quiseres mudar, muda antes da primeira publicação, porque depois já não dá.

## Ficheiros
- `App.tsx`: troca entre os ecrãs.
- `src/course.ts`: unidades, lições e tipos de exercício (aqui ajustas os números de cada lição).
- `src/progress.ts`: regras de XP, estrelas, níveis e ofensiva.
- `src/game.ts`: contas e níveis do treino rápido.
- `src/friends.ts`: amigos e disputas. `src/servidor.ts`: endereço do servidor. `src/demo.ts`: disputas contra a Faísca, sem servidor.
- `servidor/`: o que se instala no servidor e o guia.
- `src/screens/`: os ecrãs. `src/components/`: botões, teclado, ícones e mascote.
- `src/storage.ts`: o que fica guardado no telemóvel.
- `scripts/build-web.mjs`: junta a versão web num só ficheiro.
- `app.json`: nome, ícone e identificador da app.
