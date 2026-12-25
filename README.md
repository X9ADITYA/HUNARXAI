# Proof Over Pedigree

This repository contains the shared contracts and owner-specific applications.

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
