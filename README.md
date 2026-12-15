# Galeria Virtual — Bia Sousa

Plataforma de entrega profissional de **fotografias e vídeos**.

Tema escuro (preto · branco · azul) · Upload real via Firebase Storage · Painel administrativo completo.

---

## O que mudou nesta versão

- **Visual completamente redesenhado** — tema escuro sofisticado (preto, branco e azul)
- **Upload real de arquivos** — arraste fotos e vídeos direto no painel (Firebase Storage)
- **Suporte a vídeos** — abas separadas: Todas · Fotos · Vídeos
- **Espaço para logo** — coloque seu arquivo em `assets/img/logo.svg` ou `logo.png`
- Mantém: categorias, favoritos, lightbox, compartilhar, link exclusivo por cliente

---

## Como rodar localmente

```bash
# Na pasta do projeto
python -m http.server 8080
# ou
npx serve .
```

Acesse: http://localhost:8080

---

## Telas

| Página              | Caminho                          |
|---------------------|----------------------------------|
| Home                | `index.html`                     |
| Galeria do cliente  | `g/index.html?slug=nome-da-galeria` |
| Admin               | `admin/`                         |

---

## Configurar Firebase (obrigatório para upload)

Siga o arquivo **FIREBASE.md**.

Resumo rápido:
1. Ative Authentication (e-mail/senha) + Firestore + **Storage**
2. Cole as regras do FIREBASE.md
3. Crie um usuário admin
4. Cole o `firebaseConfig` em `assets/js/firebase-config.js`

---

## Logo

Substitua o arquivo:

```
assets/img/logo.svg
```

(ou coloque um `logo.png` e ajuste o `src` nos HTMLs)

O sistema tem fallback para o texto “Bia Sousa” se a imagem não carregar.

---

## Publicar na Vercel / Netlify / Hostinger

1. Suba a pasta inteira
2. Não precisa de build (é HTML/CSS/JS puro)
3. Configure o domínio se quiser

### Vercel (recomendado)

```bash
# Se tiver a CLI
vercel
```

Ou arraste a pasta no dashboard da Vercel.

Depois de publicar, o link do cliente fica no formato:

```
https://seu-dominio.vercel.app/g/?slug=nome-da-galeria
```

---

## Estrutura

```
galeria-bia/
├── index.html
├── admin/index.html
├── g/index.html
├── assets/
│   ├── css/galeria.css
│   ├── js/
│   │   ├── firebase-config.js   ← configure aqui
│   │   ├── admin.js
│   │   └── galeria.js
│   └── img/
│       ├── logo.svg             ← sua logo
│       └── favicon.svg
├── data/galerias.json           (fallback)
├── FIREBASE.md
└── README.md
```

---

**Bia Sousa** · Web & Social Media Designer
