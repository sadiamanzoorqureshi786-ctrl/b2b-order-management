# B2B Order Management Platform

Multi-role ordering system for a simulated distributor: products with stock status, carts, orders, invoices and admin controls. Built for the Arrowstack Full Stack Development internship (Task 1).

**Stack:** React (Vite) · Node.js + Express · PostgreSQL · JWT · Docker
*(Express is used instead of NestJS, a reasonable alternative allowed by the handbook.)*

## Run with Docker (recommended)
```bash
docker compose up --build
```
Open http://localhost:8080. The API runs on http://localhost:4000. Migrations and demo data load automatically.

## Run locally
Needs Node 18+ and PostgreSQL.
```bash
createdb orders
cd backend
cp .env.example .env      # edit DATABASE_URL and JWT_SECRET
npm install
npm run migrate && npm run seed
npm run dev               # API on :4000

cd ../frontend
npm install
npm run dev               # UI on :5173 (proxies /api to :4000)
```

## Demo accounts
Password for all: `Password123!`

| Email | Role | Can do |
|---|---|---|
| admin@demo.com | admin | Everything: products, stock, users, activity log, orders |
| sales@demo.com | sales | View all orders, move them through the workflow |
| customer@demo.com | customer | Browse, cart, place and cancel own orders |

## Tests
```bash
cd backend
npm run migrate && npm run seed
npm test
```
Integration tests call the real API against PostgreSQL and cover login, validation, role checks, checkout and stock, invoice tax, status rules, order privacy and the audit log.

## API summary
| Method and path | Roles | Purpose |
|---|---|---|
| POST /api/auth/register, /login · GET /api/auth/me | public / any | Accounts |
| GET /api/products · GET /:id | any | List and view (customers see listed items only) |
| POST /api/products · PATCH /:id · POST /:id/stock | admin | Create, edit, adjust stock with reason |
| GET /api/cart · PUT /items · DELETE /items/:productId | customer | Cart |
| POST /api/orders | customer | Checkout |
| GET /api/orders · GET /:id | any (customers see own) | Orders with invoice |
| PATCH /api/orders/:id/status | admin, sales | Workflow |
| POST /api/orders/:id/cancel | customer | Cancel own pending order |
| GET /api/invoices | any (customers see own) | Invoices |
| GET/POST /api/users · PATCH /:id/role | admin | Staff management |
| GET /api/audit | admin | Activity log |

Order workflow: pending → confirmed → shipped → delivered; cancelling is allowed from pending or confirmed and returns stock.

## Project layout
```
backend/   Express API, migrations/, tests/
frontend/  React UI
docs/      REQUIREMENTS.md, WORKLOG.md, EVIDENCE.md
```

## Security
Security measures (rate limiting, restricted CORS, security headers, role re-check on every request, hashed passwords, audit log) are listed with their status in [docs/SECURITY.md](docs/SECURITY.md).
Settings live in `backend/.env` (see `.env.example`). Never commit `.env`.

## Design decisions
- **Money in cents** (integers) to avoid floating point errors.
- **Row locking at checkout** (`SELECT ... FOR UPDATE` in id order) so concurrent orders cannot oversell or deadlock.
- **Prices copied into order items** so later price edits do not change past invoices.
- **Audit rows written in the same transaction** as the change, so the log can never disagree with the data.
- **404 for other customers' orders** so order IDs cannot be probed.

## Known limitations
- No payment, email or PDF invoice export
- No password reset or email verification
- JWT is stored in localStorage (simple, but exposed to XSS; httpOnly cookies are safer)
- Single warehouse, no partial shipments or returns
- Frontend has no automated tests

## Next improvements
Refresh tokens, account lockout, PDF invoices, email notifications, pagination on lists, CI pipeline running the tests, role-specific dashboards.
