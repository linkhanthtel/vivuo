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
