# Security measures

Checked against a 19-point web security checklist. The project is a local, simulated system (not deployed), so each point is marked **Done**, **Your action** (something to do before submitting), or **N/A** with the reason. This also covers the handbook rule to "follow responsible-use, security, privacy and data-integrity practices".

| # | Measure | Status | Where / what |
|---|---|---|---|
| 1 | API keys | N/A | The project uses no third-party APIs, so no keys exist. Billing is not integrated (handbook: simulated data only) |
| 2 | Environment variables | Done | Secrets and settings come from `.env` (`.env.example` is the template). Production mode refuses to start without `JWT_SECRET` |
| 3 | Admin routes protected | Done | `requireRole('admin')` on users, audit, product create/edit/stock. The hidden Admin tab is only cosmetic; the server enforces it |
| 4 | Authentication | Done | JWT with expiry. The user's current role is re-read from the database on every request, so a role change or deleted account works immediately |
| 5 | Users see only their own data | Done | Customers only get their own orders, invoices and cart. Other people's order IDs return 404 |
| 6 | Validate / sanitise forms | Done | Every route validates input with zod on the server. All SQL uses parameters (no string-built queries), which blocks SQL injection |
| 7 | XSS | Done | React escapes all output and no `dangerouslySetInnerHTML` is used. nginx sends a Content-Security-Policy. Known trade-off: the token is in localStorage (see Limitations in README) |
| 8 | Rate limiting | Done | 300 requests / 15 min per IP overall, 20 sign-in or register attempts / 15 min per IP |
| 9 | Secure API endpoints | Done | Every endpoint except health, login and register requires a valid token; unknown routes return 404 |
| 10 | CORS | Done | Only origins listed in `CORS_ORIGIN` are allowed (not `*`) |
| 11 | Security headers | Done | `helmet` on the API; X-Content-Type-Options, X-Frame-Options, Referrer-Policy and CSP on nginx |
| 12 | Debug mode off | Done | Docker runs with `NODE_ENV=production`. Errors return a short message, never a stack trace. `x-powered-by` is disabled |
| 13 | Update dependencies | Your action | Run `npm audit` in `backend/` and `frontend/` after `npm install` and fix anything high or critical. Save the output in `docs/EVIDENCE.md` |
| 14 | Remove unused packages | Done | Every dependency is used. Re-check with `npx depcheck` if you add or remove code |
| 15 | No exposed files | Done | `.env` is in `.gitignore` and `.dockerignore`; only `.env.example` is committed. Backend container runs as the non-root `node` user |
| 16 | Database | Done | Parameterised queries, foreign keys and CHECK constraints, and no database port is published by Docker Compose |
| 17 | Password hashing | Done | bcrypt (cost 10), passwords limited to 8 to 72 characters. Login gives the same error for unknown email and wrong password |
| 18 | No leaked secrets in git | Your action | Before the first push run `git status` and make sure `.env` is not listed. Never commit a real secret. The demo password and compose defaults are for local use only |
| 19 | Full audit | Your action | Run the tests, `npm audit`, then click through each role once and attach screenshots to `docs/EVIDENCE.md` |

## Also done (handbook: audit-friendly activity records)
Logins, failed logins, registrations, product changes, stock adjustments with a reason, role changes, orders and status changes are written to `audit_logs`, in the same database transaction as the change.

## Before any real deployment (not needed for the internship)
Set `SEED_DEMO_DATA=false`, use a long random `JWT_SECRET` and a strong `POSTGRES_PASSWORD`, serve over HTTPS, and consider httpOnly cookies instead of localStorage.

## From the website launch checklist (second video)
That list is for putting a public website live, so most of it does not apply here: domain email, link preview, Google indexing, analytics, WhatsApp button, contact form, payments, HTTPS and backups are all N/A for a local, simulated project. The parts that do apply: the UI is responsive (mobile layout), every page and link works, and the text and labels were proofread. Test it once in Chrome and once in another browser before you record the demo.
