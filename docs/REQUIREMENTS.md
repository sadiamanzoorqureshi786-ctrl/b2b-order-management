# Requirements: B2B Order Management Platform

## 1. Problem and stakeholders
A simulated packaging and supplies distributor takes orders by phone and spreadsheet. Stock is often oversold, invoices are made by hand, and nobody can see who changed what.

| Stakeholder | Need |
|---|---|
| Customer (business buyer) | Browse available stock, build a cart, place an order, track it, get an invoice |
| Sales rep | See all orders and move them through confirmation, shipping and delivery |
| Admin (operations manager) | Manage products, stock, staff accounts, and review an activity log |

**Decision enabled:** the admin can see real stock levels and trace every order or stock change to a person and a time.

## 2. Scope
In scope: login with three roles, product catalog with stock status, cart, checkout with stock reservation, invoice with tax, order status workflow, cancellation with restock, audit log, Docker setup.
Out of scope: real payments, email notifications, shipping integrations, multi-warehouse stock, returns.

## 3. Functional requirements
| ID | Requirement |
|---|---|
| F1 | Users sign in with email and password; self-registration creates a customer only |
| F2 | Roles: admin, sales, customer. Each API route enforces which roles may call it |
| F3 | Products have SKU, name, price, stock; status is in stock, low stock (10 or fewer) or out of stock |
| F4 | Customers add products to a cart; quantity cannot exceed stock |
| F5 | Checkout is all-or-nothing: stock is reserved, order and invoice are created, cart is cleared |
| F6 | Two buyers cannot oversell the same stock (rows are locked during checkout) |
| F7 | Invoice shows subtotal, tax (default 10%) and total; prices are copied into the order at purchase time |
| F8 | Order status: pending, confirmed, shipped, delivered, cancelled. Only valid moves are allowed |
| F9 | Customers may cancel their own pending orders; staff may cancel pending or confirmed orders; cancelling returns stock |
| F10 | Customers can only see their own orders and invoices |
| F11 | Admin can create or hide products, adjust stock with a required reason, create staff, change roles |
| F12 | Every create, status change, stock adjustment, login and role change is written to an audit log |

## 4. Non-functional requirements
- Inputs validated on the server (zod); clear error messages with HTTP 400, 401, 403, 404, 409
- Passwords hashed (bcrypt); JWT for sessions; same error for unknown email and wrong password
- Money stored as integer cents to avoid rounding errors
- Database changes through versioned SQL migrations
- Runs with one command: `docker compose up --build`

## 5. Success metrics
- All automated tests pass (see README)
- A checkout of N units reduces stock by exactly N, and cancelling restores it
- 0 routes reachable by a role that should be blocked (covered by the RBAC tests)
- Every state-changing action has an audit row

## 6. Acceptance criteria
Each requirement F1 to F12 maps to at least one test or a manual check recorded in `docs/EVIDENCE.md`.
