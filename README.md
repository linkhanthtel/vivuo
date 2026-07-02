# POS System

A simple Point of Sale (POS) web app for small businesses. Staff can log in, add products, make sales, print receipts, and process refunds or void orders.

---

## For the person setting up the app

### What you need

- **Python 3.10, 3.11, or 3.12** (not 3.14 – see [docs/TESTING.md](docs/TESTING.md))
- A computer or server that can run Python and be reached by a browser (same machine or on the network)

### Run the app (development)

1. Open a terminal in this folder.
2. Create a virtual environment (recommended):
   ```bash
   python3.11 -m venv .venv
   source .venv/bin/activate   # On Windows: .venv\Scripts\activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Start the server:
   ```bash
   uvicorn main:app --host 0.0.0.0 --port 8000
   ```
5. Open a browser and go to: **http://localhost:8000**  
   (On another device on the same network, use **http://&lt;this-computer-ip&gt;:8000**.)

### Default login

- The app may ship with a default username/password. Check the code or your deployment notes. Change it or set up proper users before giving access to staff.

### Stopping the app

- In the terminal where it’s running, press **Ctrl+C**.

### Production

- Run behind HTTPS (e.g. reverse proxy like Nginx or Caddy).
- Keep the database file (`pos.db`) backed up regularly.
- Use a process manager (e.g. systemd, supervisor) or a hosting platform so the app restarts if it crashes.

### Deployment (Fly.io)

The app deploys to [Fly.io](https://fly.io) automatically via GitHub Actions: every push to the `main` branch runs the **Fly Deploy** workflow (`.github/workflows/fly-deploy.yml`), which builds and releases the app. This workflow authenticates using a `FLY_API_TOKEN` secret stored in the GitHub repository.

#### Rotating the Fly deploy token

If a deploy fails with `Error: Authenticate: token validation error`, the `FLY_API_TOKEN` secret is missing, expired, or invalid and needs to be replaced:

1. Create a new deploy token (requires `flyctl` installed and being logged in with `fly auth login`):
   ```bash
   fly tokens create deploy -a vivuo-pos
   ```
2. Copy the full output (including the `FlyV1 ...` prefix) and store it as the GitHub secret:
   ```bash
   gh secret set FLY_API_TOKEN --body "PASTE_TOKEN_HERE"
   ```
3. Re-run the deploy by pushing to `main` again, or re-running the failed workflow:
   ```bash
   gh run rerun <run-id>
   ```

**Why:** Deploys run in GitHub Actions, which has no access to your local Fly login. It relies entirely on this stored token to authenticate. A valid token is the only thing that lets CI release the app on your behalf.

**When to rotate:**

- The deploy fails with a `token validation error` (expired or invalid token).
- The token was leaked or accidentally committed/shared — revoke and replace it immediately.
- You're setting up deployment for the first time and no secret exists yet.
- As routine hygiene, periodically (e.g. every few months), since deploy tokens are long-lived credentials.

> Tip: install `flyctl` on macOS with `brew install flyctl`. If it's installed but `fly` isn't found, run `brew link flyctl`.

---

## For staff (no tech background)

- Use **Help** in the menu for a short “How to use” guide inside the app.
- A printable guide is in **docs/USER_GUIDE.md** (your manager can share or print it).
- A **Support** link in the app footer opens your email client to request assistance.

---

## Project layout

- `main.py` – Backend API and database
- `templates/index.html` – Single-page frontend
- `static/` – CSS and JavaScript
- `tests/` – API tests (run with `pytest`)
- `docs/` – User guide, testing, and benchmark notes

## Run tests

```bash
pip install -r requirements.txt
python -m pytest tests/ -v --tb=short
```
