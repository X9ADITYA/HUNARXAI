# Deploying on Azure

One VM runs the backend, integrity service, PostgreSQL and Caddy (HTTPS).
The website stays on Firebase Hosting. 

Needs: Azure CLI (`az login` done) and your local `.env`. Commit your code first:
only committed files are sent.

VM created on 25 Dec 2026: `hunarx-9329.eastasia.cloudapp.azure.com` (skip step 1).
The servers are running (Judge0 is not installed) and the website points at them. Deploy from the PC that created the
VM: it has the SSH key and the server `.env`.

From this folder, in PowerShell:

1. `.\create-vm.ps1` creates the VM and prints its address. It spends credit.
   If Azure refuses the region or size, try `-Location` or `-Size`.
2. `.\make-env.ps1 -SiteAddress <address>` writes the server's `.env`.
3. `.\deploy.ps1 -Address <address>` builds and starts everything. Run it again
   after any code or setting change.

Then point the website at it, from the repository root:

    $env:VITE_API_URL = "https://<address>"
    $env:VITE_USE_MOCKS = "false"
    npm run build
    firebase deploy --only hosting --account <the account that owns hunarx-96baa>

## Code runner (Judge0)

The three-level test needs it to run students' code.

    scp judge0.sh azureuser@<address>:
    ssh azureuser@<address> "bash judge0.sh"

Run the `ssh` line again after the reboot. Then set `JUDGE0_URL` and
`JUDGE0_TOKEN` in `.env` here and run `deploy.ps1`. A 4 GB VM may be tight.

## Looking after it

- Logs: `ssh azureuser@<address> "cd hunarx/deploy/azure && sudo docker compose logs --tail 100"`
- Stop paying for the VM for a while: `az vm deallocate -g hunarx -n hunarx-vm`
  (start with `az vm start`). The disk and IP address still cost a little.
- Delete everything, including the database and recordings: `az group delete -n hunarx`
