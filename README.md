# NEXUS

Workspace inteligente para documentos, compilado com Vite e publicado no GitHub Pages.

## Desenvolvimento

```bash
npm ci
npm run dev
```

## Publicação

O workflow `.github/workflows/pages.yml` compila a aplicação com `npm run build` e publica a pasta `dist` no GitHub Pages a cada push em `main`.

Como o repositório usa a URL `https://narayankosloski.github.io/NEXUS/`, o build define `PAGES_BASE=/NEXUS/`. Para publicar na raiz de um domínio próprio, altere essa variável para `/` e atualize o domínio personalizado nas configurações do GitHub Pages.

## Firebase

1. Crie um projeto no [Firebase Console](https://console.firebase.google.com/).
2. Ative **Authentication → Sign-in method → Google**.
3. Crie um Firestore em modo produção e um bucket do Cloud Storage.
4. Copie `.env.example` para `.env.local` e preencha com a configuração Web do projeto.
5. No Firebase Console, adicione `narayankosloski.github.io` aos domínios autorizados do Authentication.
6. Publique as regras versionadas neste repositório:

```bash
npm install --global firebase-tools
firebase login
firebase use --add
firebase deploy --only firestore:rules,storage
```

Para o GitHub Pages, cadastre as mesmas chaves como **Actions Variables** no repositório (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID` e `VITE_FIREBASE_APP_ID`). O workflow injeta essas variáveis durante o build.

A aplicação continua funcionando localmente sem Firebase. Depois do login, a sincronização é manual: metadados e texto OCR revisado vão ao Firestore, enquanto o arquivo original só é enviado ao Storage quando o usuário aciona explicitamente o backup.
