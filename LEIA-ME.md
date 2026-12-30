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
- Tudo fica guardado no telemóvel. Não há contas de utilizador nem servidor.

## 1. Experimentar no teu iPhone (a partir do Windows)
1. Instala o **Node.js LTS**: https://nodejs.org
2. Descomprime esta pasta, abre-a no terminal (PowerShell) e corre:
   ```
   npm install
   npx expo start
   ```
3. No iPhone instala a app **Expo Go** (App Store) e lê o código QR que aparece no terminal com a câmara.
   O computador e o iPhone têm de estar na mesma rede Wi-Fi. Se não der, usa `npx expo start --tunnel`.

## 2. Publicar na App Store (sem Mac)
1. Inscreve-te no **Apple Developer Program** (cerca de 99 € por ano): https://developer.apple.com/programs/
2. Cria uma conta grátis em https://expo.dev
3. Na pasta do projeto:
   ```
   npx eas-cli@latest login
   npx eas-cli@latest build -p ios --profile production
   ```
   A build é feita na nuvem da Expo. Pede o teu Apple ID e trata dos certificados sozinha.
4. Envia para a App Store:
   ```
   npx eas-cli@latest submit -p ios
   ```
5. No **App Store Connect** (https://appstoreconnect.apple.com) preenche a página da app: descrição, capturas de ecrã, classificação etária, política de privacidade (a app não recolhe dados) e envia para revisão.

Antes de publicar, muda `com.tiago.calculorapido` no `app.json` para um identificador teu, se quiseres.
Para Android é o mesmo, com `-p android` (conta Google Play: 25 $ uma vez).

## Ficheiros
- `App.tsx`: troca entre os ecrãs.
- `src/course.ts`: unidades, lições e tipos de exercício (aqui ajustas os números de cada lição).
- `src/progress.ts`: regras de XP, estrelas, níveis e ofensiva.
- `src/game.ts`: contas e níveis do treino rápido.
- `src/screens/`: os ecrãs. `src/components/`: botões, teclado, ícones e mascote.
- `src/storage.ts`: o que fica guardado no telemóvel.
- `scripts/build-web.mjs`: junta a versão web num só ficheiro.
- `app.json`: nome, ícone e identificador da app.
