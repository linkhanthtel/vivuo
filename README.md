# POS System (Vivuo)

A simple Point of Sale (POS) web app for small businesses. Staff can add products, make sales, print receipts, and process refunds or void orders.

**Access today:** the app opens in the browser with **no login**. (Auth is planned for later.)

---

## Getting started for developers

### Prerequisites

- **Python 3.11** preferred (3.10 or 3.12 also work; **not 3.14** — see [docs/TESTING.md](docs/TESTING.md))
- Optional: [Docker Desktop](https://www.docker.com/products/docker-desktop/) for Option B
- Git

The repo pins Python via [.python-version](.python-version) (`3.11`).

Copy optional env vars if you need them:

```bash
cp .env.example .env
```

Local defaults work without a `.env`. Do not commit `.env`.

### Option A — Python (recommended for coding)

1. Clone and enter the repo:
   ```bash
   git clone https://github.com/linkhanthtel/vivuo.git
   cd vivuo
   ```
2. Create and activate a virtual environment:
   ```bash
   python3.11 -m venv .venv
   source .venv/bin/activate   # Windows: .venv\Scripts\activate
   ```
3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```
4. Start the server (reload watches file changes):
   ```bash
   uvicorn main:app --reload --host 0.0.0.0 --port 8000
   ```
5. Open **http://localhost:8000**  
   On another device on the same network: **http://&lt;this-computer-ip&gt;:8000**

Stop with **Ctrl+C**.

### Option B — Docker

1. From the project root:
   ```bash
   docker compose up --build
   ```
2. Open **http://localhost:8000**

Data (SQLite DB + uploads) persists in a Docker volume named `pos_data`.

Stop with **Ctrl+C**, or in another terminal: `docker compose down`.

### Run tests

Same commands CI uses (Python 3.11 + `requirements.txt`):

```bash
pip install -r requirements.txt
python -m pytest tests/ -v --tb=short
```

More detail: [docs/TESTING.md](docs/TESTING.md) and [docs/TESTING_AND_CI.md](docs/TESTING_AND_CI.md).

### Verification checklist

Before you consider a fresh machine “ready”:

1. Option A: `uvicorn` serves the UI at `/`
2. `pytest tests/ -v --tb=short` is green
3. Option B: `docker compose up --build` serves **http://localhost:8000**
4. Smoke test in the UI: create a product and complete a sale
5. CI matches local: Python 3.11 → `pip install -r requirements.txt` → pytest

### Contributing / CI/CD

See [CONTRIBUTING.md](CONTRIBUTING.md). In short:

- Push or open a PR → **CI** runs tests ([`.github/workflows/ci.yml`](.github/workflows/ci.yml))
- Merge to `main` → **Fly Deploy** ([`.github/workflows/fly-deploy.yml`](.github/workflows/fly-deploy.yml))

### Optional: experimental chatbot

[`chatbot.py`](chatbot.py) is a **local-only** Ollama demo. It is **not** part of the POS app, not in Docker, and not required. Skip it unless you are experimenting with LangChain + Ollama.

---

## For staff (no tech background)

- Use **Help** in the menu for a short “How to use” guide inside the app.
- A printable guide is in **docs/USER_GUIDE.md** (your manager can share or print it).
- A **Support** link in the app footer opens your email client to request assistance.

---

## Production notes

- Run behind HTTPS (e.g. reverse proxy like Nginx or Caddy), or use Fly.io.
- Keep the database (`pos.db` or the Fly volume) backed up regularly.
- Use a process manager or hosting platform so the app restarts if it crashes.

### Deployment (Fly.io)

The app deploys to [Fly.io](https://fly.io) automatically via GitHub Actions: every push to `main` runs **Fly Deploy**, which builds from the Dockerfile and releases the app. Auth uses the `FLY_API_TOKEN` GitHub secret.

Full first-time setup: [docs/DEPLOY_FLY.md](docs/DEPLOY_FLY.md).

#### Rotating the Fly deploy token

If a deploy fails with `Error: Authenticate: token validation error`, replace `FLY_API_TOKEN`:

1. Create a new deploy token (requires `flyctl` and `fly auth login`):
   ```bash
   fly tokens create deploy -a vivuo-pos
   ```
2. Store it as the GitHub secret:
   ```bash
   gh secret set FLY_API_TOKEN --body "PASTE_TOKEN_HERE"
   ```
3. Re-run the deploy (push to `main`, or `gh run rerun <run-id>`).

**Why:** GitHub Actions has no access to your local Fly login; it needs this stored token.

**When to rotate:** token validation errors; leaked token; first-time setup; periodic hygiene.

> Tip: on macOS, `brew install flyctl`. If `fly` is not found, run `brew link flyctl`.

---

## Project layout

- `main.py` – Backend API and database
- `templates/index.html` – Single-page frontend
- `static/` – CSS and JavaScript
- `tests/` – API tests (run with `pytest`)
- `docs/` – User guide, testing, and deploy notes
- `Dockerfile` / `docker-compose.yml` – Container run (Fly + local)
- `CONTRIBUTING.md` – How to contribute
- `chatbot.py` – Optional local Ollama experiment (not part of POS)
