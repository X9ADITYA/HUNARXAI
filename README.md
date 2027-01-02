# Proof Over Pedigree

This repository contains the shared contracts and owner-specific applications.

## Run it without API keys

```bash
npm install
npm run dev
```

Open http://localhost:3000 and sign in with Google or email. With no `.env`, the
page uses the online backend, which holds the AI keys. Tests you take there are
saved online, like on the website.

To run your own backend and integrity service, copy `.env.example` to `.env`, set
`VITE_API_URL=http://localhost:8000` and add your own keys.

Never commit `.env` or a key: this repository is public.

## Run separately

### Frontend

The existing frontend implementation remains in the repository root because Vivek owns `/frontend`.

```bash
npm install
npm run dev -- --port 5173
npm run build
npm run test
npm run lint
```

Do not place secrets in `VITE_*` variables.

### Backend

Aditya owns `/backend`. Its FastAPI skeleton is not created here because that would violate the shared folder ownership rule.

### Integrity

Abhishek owns `/integrity`. Its FastAPI skeleton is not created in this prompt pass because the repository setup must first respect existing ownership and branch boundaries.

### Contracts

```bash
python scripts/validate_contracts.py
python scripts/folder_guard.py abhishek/test contracts/openapi.yaml
```
