# POS App Benchmark / Improvement Checklist

Use this list to bring the app up to a production-ready benchmark. Tick items as you complete them.

---

## Backend (API & Data)

- [x] **Input validation** – Server-side validation for products (price ≥ 0, stock ≥ 0, name non-empty) and orders (quantity ≥ 1). See Pydantic validators in `main.py`.
- [ ] **Discount/tax bounds** – Validate `tax_rate` 0–100, `discount_value` non-negative, `amount_tendered` ≥ 0 when provided.
- [ ] **Pagination** – Add optional `skip`/`limit` (or `page`/`page_size`) to `GET /api/products` and `GET /api/orders` for large datasets.
- [ ] **CORS** – If you ever serve the frontend from another origin, add `CORSMiddleware` in FastAPI.
- [ ] **Health check** – Add `GET /health` or `GET /api/health` returning 200 for load balancers and monitoring.
- [ ] **Structured error format** – Optional: custom exception handler so all errors return `{ "detail": "...", "code": "..." }` consistently.

---

## Security & Auth

- [x] **Login** – Auth is in place for Management.
- [ ] **HTTPS** – Use HTTPS in production; enforce in reverse proxy or app.
- [ ] **Secrets** – Store DB path, secrets, and API keys in environment variables (e.g. `.env`), not in code.
- [ ] **Rate limiting** – Optional: add rate limiting on login and/or API to reduce abuse.

---

## Frontend & UX

- [x] **Error feedback** – Notifications on API errors and delete confirmation for products.
- [ ] **Loading states** – Show spinner or “Loading…” when fetching products/orders so the UI doesn’t look stuck.
- [ ] **Offline / retry** – Optional: detect failed requests and show “Retry” or queue actions when back online.
- [ ] **Accessibility** – Ensure focus management in modals, ARIA labels on icon buttons, and keyboard navigation where needed.
- [ ] **Void/refund confirmation** – Explicit “Are you sure?” before void or refund (similar to delete product).

---

## Testing & CI

- [x] **API tests** – Pytest suite for products, orders, refund, void, image upload.
- [x] **CI** – GitHub Actions runs tests on push/PR.
- [ ] **Coverage** – Add `pytest-cov` and fail CI if coverage drops below a threshold (optional).
- [ ] **E2E tests** – Optional: Playwright or Cypress for critical flows (login, add product, checkout).

---

## Operations & Reliability

- [ ] **Logging** – Use Python `logging` for errors and important actions (order created, refund, void); avoid `print` in production.
- [ ] **Database backups** – Back up `pos.db` regularly if using file-based SQLite in production.
- [ ] **Migrations** – For schema changes, consider a migration tool (e.g. Alembic) instead of ad-hoc `run_order_migration()`.

---

## Performance

- [ ] **DB indexing** – Add indexes on frequently queried columns (e.g. `orders.created_at`, `products.category`) if the dataset grows.
- [ ] **Static assets** – Ensure images and JS/CSS are cached (headers or CDN) in production.
- [ ] **Lazy load orders** – For orders list, load in pages or virtual scroll if you have many orders.

---

## How to use this

1. Pick a section (e.g. Backend or Security) and implement the unchecked items that matter for your environment.
2. Re-run tests after changes: `python -m pytest tests/ -v --tb=short`.
3. Update the checklist (e.g. move items to a “Done” section or tick them) as you go.

If you have a specific benchmark document (e.g. from a client or course), add its criteria to this file and track them the same way.
