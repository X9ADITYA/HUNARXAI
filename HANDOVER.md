# HunarX handover

For a new Claude session (cloud or local) taking over. Checked on 31 December 2026.

This repository is public. **Never write a key, password, admin code, account email or
subscription ID into it.**

## Read first

1. `AGENTS.md`: product rules, API, folder owners, decisions. It wins over this file.
2. `contracts/`: `openapi.yaml`, `internal.yaml`, `peer-teaching.md`.
3. `deploy/azure/README.md`: server setup.

## What is where

| Part | Where in the repo | Where it runs |
|---|---|---|
| Website (React + Vite) | root: `src/`, `public/` | Firebase Hosting, project `hunarx-96baa`: https://hunarx-96baa.web.app |
| Backend (FastAPI) | `backend/` | Azure VM, Docker |
| Integrity service (FastAPI) | `integrity/` | same VM |
| PostgreSQL 16 | `deploy/azure/docker-compose.yml` | same VM |
| HTTPS | `deploy/azure/Caddyfile` | same VM |
| API address | | https://hunarx-9329.eastasia.cloudapp.azure.com |
| Code runner (Judge0) | `deploy/azure/judge0.sh` | **not installed** |
| Login | Firebase Authentication | same Firebase project |

Azure: "Azure for Students" subscription, resource group `hunarx`, VM `hunarx-vm`
(`Standard_B2als_v2`, East Asia, Ubuntu 22.04, user `azureuser`), about 38 USD a month of
credit. Server folder `~/hunarx`; it is a copy of the files, not a git checkout.

GitHub: `X9ADITYA/HUNARXAI`. Latest work is on `abhishek/test-flow` (merged into `main` by
pull request 6). Never push to `main`; branch names start with the owner's name.

## State on 31 December

- Website answers 200. All four containers were up for 5 days, disk 6% used.
- `/health` says `degraded` with `integrity: unavailable`. The deploy script expects this
  while Judge0 is missing. The integrity service itself answers requests.
- The three-level SQL and Python test needs Judge0, so it cannot run code online.
- Server code matches commit `2a7e8a3` except `backend/tests/test_peer.py`,
  `backend/tests/test_peer_plan.py` and `contracts/peer-teaching.md`.
- The integrity log had HTTP 400 from two Gemini models on one review call. Not investigated.
- CI passes on the latest push. On pull requests the `folder-guard` job failed.
- Not checked: that the live website was built from the latest commit, Google login,
  microphones and camera online.

## Run and test

```bash
npm ci && npm run lint && npm run test && npm run build
cd backend && pip install -r requirements.txt && python -m pytest -q    # needs TEST_DATABASE_URL (PostgreSQL)
cd integrity && pip install -r requirements.txt && python -m pytest -q
python scripts/validate_contracts.py
```

After changing a spoken instruction, run `scripts/make_audio.py` (needs a Gemini key).

## Settings (names only)

`.env.example` explains each one; `deploy/azure/.env.example` lists what the server uses.

- Secrets: `GEMINI_API_KEY`, `AI_API_KEY`, `SARVAM_API_KEY`, `RUNWARE_API_KEY`,
  `ASSEMBLYAI_API_KEY` (only in the local `.env`), `BHASHINI_KEYS`, `SERVICE_KEY`,
  `JWT_SECRET`, `POSTGRES_PASSWORD`, `ADMIN_CODE`, `JUDGE0_TOKEN`, `TURN_PASSWORD`.
- Other server settings: `SITE_ADDRESS`, `FRONTEND_ORIGIN`, `FIREBASE_PROJECT_ID`,
  `REVIEWER_EMAILS`, `DEMO_LOGIN`, `AI_BASE_URL`, `AI_MODEL`, `REALTIME_MODEL`,
  `JUDGE0_URL`, `PEER_AI_CHALLENGES`, `TURN_URL`, `TURN_USERNAME`.
- Website build: `VITE_API_URL`, `VITE_USE_MOCKS`, `VITE_FIREBASE_API_KEY`,
  `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`.
  The `VITE_FIREBASE_*` values are in the Firebase console under project settings.

## What only the owner's PC has

A cloud session gets the repository and nothing else. These stay on the PC:

- `.env` (all local settings and keys)
- `deploy/azure/.env` (server settings; `POSTGRES_PASSWORD` must stay the same or the
  backend cannot open the existing database)
- the SSH key for the VM, in the user's `.ssh` folder
- the Azure, Firebase and GitHub logins
- `demo/video/` and the other uncommitted files in `demo/`

The database and test recordings exist only on the VM. There is no backup.

So a cloud session can change code, test it, push branches and open pull requests. It
deploys only through GitHub.

## Deploying from GitHub (cloud sessions)

Push the commit to `abhishek/deploy`. `.github/workflows/deploy.yml` runs the tests,
updates the servers, then the website. Deploy only when the owner asks.

```bash
git push origin HEAD:abhishek/deploy
```

It needs a one-time setup that the owner runs on the PC:
`scripts/setup-cloud-deploy.ps1`. Without it the run stops and says so. Without a
Firebase key only the servers are updated. To make the key: Google Cloud console, project
`hunarx-96baa`, IAM, Service accounts, create one with the role "Firebase Hosting Admin",
add a JSON key, then run the script with `-FirebaseKeyFile <file>`.

Server settings are not sent: they stay in the `.env` on the server. To change one, use
`deploy.ps1` from the PC.

## Deploying from the PC

Commit first: only committed files are sent. In PowerShell:

```powershell
cd deploy/azure; .\deploy.ps1 -Address hunarx-9329.eastasia.cloudapp.azure.com
```

Website, from the repository root:

```powershell
$env:VITE_API_URL = "https://hunarx-9329.eastasia.cloudapp.azure.com"; $env:VITE_USE_MOCKS = "false"; npm run build; if ($?) { firebase deploy --only hosting }
```

Logs:

```powershell
ssh azureuser@hunarx-9329.eastasia.cloudapp.azure.com "cd hunarx/deploy/azure && sudo docker compose logs --tail 100"
```

`az` commands on the PC were blocked on 31 December (`AADSTS530035`, security defaults);
run `az login` again. SSH and deploying do not need `az`.

To save credit: `az vm deallocate -g hunarx -n hunarx-vm`, then `az vm start` with the same
names. `az group delete -n hunarx` destroys everything, including the database.
