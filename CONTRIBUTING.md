# Contributing to Vivuo

Thanks for helping improve the POS app. This guide covers the day-to-day developer loop.

## Prerequisites

- **Python 3.11** (see [.python-version](.python-version); avoid 3.14 — see [docs/TESTING.md](docs/TESTING.md))
- Optional: Docker Desktop for `docker compose`
- GitHub access to this repository

Setup: follow **Getting started for developers** in [README.md](README.md).

## Do not commit

These are gitignored and must stay local:

- `.env` (secrets / machine-specific config — use [.env.example](.env.example) as a template)
- `.venv/` and other virtualenvs
- `*.db` / SQLite files (e.g. `pos.db`)
- Uploaded product images under `static/uploads/` (keep the folder via `.gitkeep`)

## Workflow

1. **Create a branch** from up-to-date `main`:
   ```bash
   git checkout main
   git pull
   git checkout -b feature/short-description
   ```
2. **Make a small, focused change.**
3. **Test locally** (same as CI):
   ```bash
   source .venv/bin/activate
   pip install -r requirements.txt
   python -m pytest tests/ -v --tb=short
   ```
4. **Push and open a pull request** against `main`:
   ```bash
   git push -u origin HEAD
   gh pr create
   ```
5. **Wait for CI** ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) — install deps + pytest on Python 3.11. Fix failures before merge.
6. **Merge when green.** Push/merge to `main` triggers **Fly Deploy** ([`.github/workflows/fly-deploy.yml`](.github/workflows/fly-deploy.yml)).

```text
branch → change → pytest locally → PR → CI green → merge → Fly deploy
```

## Coding notes

- Prefer Python 3.11 for local work so behavior matches CI and the Docker image.
- Keep PRs small so CI/CD feedback stays fast.
- `chatbot.py` is an **optional local experiment** (Ollama). Do not treat it as part of the POS product or production image.
- Deploy / Fly details: [docs/DEPLOY_FLY.md](docs/DEPLOY_FLY.md). Token rotation is documented in the README.

## Docs worth reading

| Doc | Purpose |
|-----|---------|
| [README.md](README.md) | Run locally (venv or Docker) |
| [docs/TESTING.md](docs/TESTING.md) | How to run and interpret tests |
| [docs/TESTING_AND_CI.md](docs/TESTING_AND_CI.md) | What CI covers |
| [docs/DEPLOY_FLY.md](docs/DEPLOY_FLY.md) | Production deploy on Fly.io |
| [docs/USER_GUIDE.md](docs/USER_GUIDE.md) | Staff-facing usage |
