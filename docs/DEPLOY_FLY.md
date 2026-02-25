# Deploy POS System to Fly.io

This guide walks you through deploying your POS app to [Fly.io](https://fly.io).

## Prerequisites

- A [Fly.io account](https://fly.io/app/sign-up)
- [flyctl](https://fly.io/docs/flyctl/install/) (Fly.io CLI) installed
- Project files: `Dockerfile`, `fly.toml`, updated `main.py` (already in this repo)

---

## Step 1: Install Flyctl

**macOS (Homebrew):**
```bash
brew install flyctl
```

**macOS/Linux (script):**
```bash
curl -L https://fly.io/install.sh | sh
```

**Windows (PowerShell):**
```powershell
powershell -Command "iwr https://fly.io/install.ps1 -useb | iex"
```

Verify:
```bash
flyctl version
```

---

## Step 2: Sign In to Fly.io

```bash
flyctl auth login
```

This opens a browser to sign in or create an account.

---

## Step 3: Launch the App

From the project root (`/Users/linkhanthtel/Projects/vivuo`):

```bash
fly launch --no-deploy
```

- **App name:** Accept the suggested name (e.g. `vivuo-pos`) or choose one.
- **Region:** Pick a region near your users.
- When asked to add PostgreSQL/Redis, say **No** (we use SQLite on a volume).

`--no-deploy` creates the app without deploying so we can add the volume first.

---

## Step 4: Create a Volume (for SQLite + uploads)

Create a persistent volume for the database and product images. **The volume must be in the same region as your app.** Use the same region you chose in Step 3 (e.g. `iad` for Virginia, `lax` for Los Angeles, `ams` for Amsterdam).

```bash
fly volumes create pos_data --region <YOUR_REGION> --size 1
```

---

## Step 5: Deploy

```bash
fly deploy
```

This builds the Docker image and deploys to Fly.io.

---

## Step 6: Open the App

```bash
fly open
```

Or visit: `https://<your-app-name>.fly.dev`

---

## Useful Commands

| Command | Description |
|---------|-------------|
| `fly status` | App and machine status |
| `fly logs` | Stream logs |
| `fly ssh console` | SSH into the app |
| `fly deploy` | Re-deploy after code changes |
| `fly scale count 0` | Scale to 0 machines (saves cost) |
| `fly scale count 1` | Scale back to 1 machine |

---

## Environment Variables

Set in `fly.toml` or via `fly secrets set`:

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | 8080 | Port the app listens on |
| `DATABASE_PATH` | ./pos.db | SQLite file path (use `/data/pos.db` on Fly) |
| `UPLOAD_DIR` | static/uploads | Product image upload directory |

---

## Custom Domain (Optional)

1. Add a custom domain:
   ```bash
   fly certs add yourdomain.com
   ```
2. Add the suggested CNAME record at your DNS provider.
3. Check certificate status: `fly certs show yourdomain.com`

---

## Backing Up SQLite

Because the DB lives in a Fly volume:

```bash
fly ssh console -C "cat /data/pos.db" > pos_backup.db
```

Or use [volume snapshots](https://fly.io/docs/volumes/snapshots/).

---

## Cost

- **Free tier:** 3 shared-cpu VMs (256MB), 3GB persistent storage.
- This app uses ~1GB RAM and 1 volume.
- See [Fly.io pricing](https://fly.io/docs/about/pricing/) for details.

---

## Troubleshooting

**App won't start**
- Check logs: `fly logs`
- Confirm the volume exists and region matches: `fly volumes list`

**502 Bad Gateway**
- Ensure the app binds to `0.0.0.0` and uses the `PORT` env var (already configured).

**Database empty after deploy**
- Volume must exist before first deploy. Run `fly volumes create` before `fly deploy`.
