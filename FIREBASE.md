# Firebase — Configuração completa (Auth + Firestore + Storage)

## 1. Ative os serviços no Console Firebase

1. **Authentication** → método E-mail/senha → ativar
2. Crie um usuário admin (Authentication → Users → Add user)
3. **Firestore Database** → criar banco (modo produção)
4. **Storage** → ativar (modo produção)

## 2. Regras do Firestore

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /galerias/{id} {
      allow read: if true;
      allow write: if request.auth != null;
    }
    match /clientes/{id} {
      allow read, write: if request.auth != null;
    }
  }
}
```

## 3. Regras do Storage (importante!)

```
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /galerias/{galeriaId}/{allPaths=**} {
      allow read: if true;
      allow write: if request.auth != null
                   && request.resource.size < 100 * 1024 * 1024
                   && (request.resource.contentType.matches('image/.*')
                       || request.resource.contentType.matches('video/.*'));
    }
  }
}
```

> Limite de 100 MB por arquivo. Ajuste se precisar de vídeos maiores.

## 4. Config do site

Edite **apenas** o arquivo:

```
assets/js/firebase-config.js
```

Cole o `firebaseConfig` do Console → ⚙️ → Seus apps → Configuração do SDK.

O `storageBucket` já deve aparecer automaticamente.

## 5. Login admin

Use o e-mail e senha que você criou no Authentication.

---

### Dica

Depois de ativar o Storage, o upload de fotos e vídeos funciona direto do painel (arrastar e soltar). Não precisa mais colar links.
