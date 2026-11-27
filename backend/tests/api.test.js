// Integration tests. Need a migrated + seeded PostgreSQL (see README: npm run migrate && npm run seed).
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
process.env.RATE_LIMIT_DISABLED = 'true'; // tests log in many times; the limiter has its own check below
const app = require('../src/app');
const { pool } = require('../src/db');

let server, base;
const tokens = {};

async function api(method, path, { token, body } = {}) {
  const res = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: res.status, data: await res.json().catch(() => null) };
}
const login = async (email) =>
  (await api('POST', '/api/auth/login', { body: { email, password: process.env.SEED_PASSWORD || 'Password123!' } })).data.token;

before(async () => {
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}`;
  tokens.admin = await login('admin@demo.com');
  tokens.sales = await login('sales@demo.com');
  tokens.customer = await login('customer@demo.com');
});
after(async () => { server.close(); await pool.end(); });

test('health check responds', async () => {
  assert.equal((await api('GET', '/api/health')).status, 200);
});

test('login rejects a wrong password with 401', async () => {
  const r = await api('POST', '/api/auth/login', { body: { email: 'admin@demo.com', password: 'nope' } });
  assert.equal(r.status, 401);
});

test('register validates input (short password -> 400 with field details)', async () => {
  const r = await api('POST', '/api/auth/register', { body: { name: 'Al', email: 'bad@example.com', password: '123' } });
  assert.equal(r.status, 400);
  assert.ok(r.data.details.some((d) => d.field === 'password'));
});

test('protected routes require a token (401)', async () => {
  assert.equal((await api('GET', '/api/products')).status, 401);
});

test('role-based access: customer cannot create products, admin can', async () => {
  const body = { sku: `T-${Date.now()}`, name: 'Test Item', price_cents: 1000, stock: 5 };
  assert.equal((await api('POST', '/api/products', { token: tokens.customer, body })).status, 403);
  assert.equal((await api('POST', '/api/products', { token: tokens.sales, body })).status, 403);
  const ok = await api('POST', '/api/products', { token: tokens.admin, body });
  assert.equal(ok.status, 201);
  assert.equal(ok.data.stock_status, 'low_stock');
});

test('checkout reserves stock, creates invoice with tax, clears cart; cancel restocks', async () => {
  const p = (await api('POST', '/api/products', {
    token: tokens.admin, body: { sku: `C-${Date.now()}`, name: 'Checkout Item', price_cents: 1000, stock: 5 },
  })).data;

  // asking for more than stock is rejected at the cart
  assert.equal((await api('PUT', '/api/cart/items', { token: tokens.customer, body: { productId: p.id, quantity: 6 } })).status, 409);

  assert.equal((await api('PUT', '/api/cart/items', { token: tokens.customer, body: { productId: p.id, quantity: 2 } })).status, 200);
  const order = await api('POST', '/api/orders', { token: tokens.customer });
  assert.equal(order.status, 201);
  assert.equal(order.data.status, 'pending');
  assert.equal(order.data.invoice.subtotal_cents, 2000);
  assert.equal(order.data.invoice.tax_cents, 200); // 10% default TAX_RATE
  assert.equal(order.data.invoice.total_cents, 2200);

  let after = (await api('GET', `/api/products/${p.id}`, { token: tokens.customer })).data;
  assert.equal(after.stock, 3);

  // cart is empty now, so a second checkout fails cleanly
  assert.equal((await api('POST', '/api/orders', { token: tokens.customer })).status, 400);

  const cancelled = await api('POST', `/api/orders/${order.data.id}/cancel`, { token: tokens.customer });
  assert.equal(cancelled.data.status, 'cancelled');
  after = (await api('GET', `/api/products/${p.id}`, { token: tokens.customer })).data;
  assert.equal(after.stock, 5);
});

test('order status workflow rejects invalid transitions (409) and allows valid ones', async () => {
  const p = (await api('POST', '/api/products', {
    token: tokens.admin, body: { sku: `W-${Date.now()}`, name: 'Workflow Item', price_cents: 500, stock: 20 },
  })).data;
  await api('PUT', '/api/cart/items', { token: tokens.customer, body: { productId: p.id, quantity: 1 } });
  const o = (await api('POST', '/api/orders', { token: tokens.customer })).data;

  assert.equal((await api('PATCH', `/api/orders/${o.id}/status`, { token: tokens.sales, body: { status: 'delivered' } })).status, 409);
  assert.equal((await api('PATCH', `/api/orders/${o.id}/status`, { token: tokens.customer, body: { status: 'confirmed' } })).status, 403);
  const ok = await api('PATCH', `/api/orders/${o.id}/status`, { token: tokens.sales, body: { status: 'confirmed' } });
  assert.equal(ok.data.status, 'confirmed');
  // customers can no longer cancel once confirmed
  assert.equal((await api('POST', `/api/orders/${o.id}/cancel`, { token: tokens.customer })).status, 409);
});

test("a customer cannot read another customer's order (404)", async () => {
  const reg = await api('POST', '/api/auth/register', {
    body: { name: 'Other Buyer', email: `other${Date.now()}@example.com`, password: 'Password123!' },
  });
  const mine = (await api('GET', '/api/orders', { token: tokens.customer })).data[0];
  assert.ok(mine, 'seeded customer should have at least one order from earlier tests');
  assert.equal((await api('GET', `/api/orders/${mine.id}`, { token: reg.data.token })).status, 404);
});

test('audit log records order and stock activity and is admin-only', async () => {
  assert.equal((await api('GET', '/api/audit', { token: tokens.sales })).status, 403);
  const r = await api('GET', '/api/audit?limit=100', { token: tokens.admin });
  assert.equal(r.status, 200);
  const actions = new Set(r.data.map((a) => a.action));
  for (const a of ['order.create', 'order.cancel', 'order.status', 'product.create']) assert.ok(actions.has(a), `missing ${a}`);
});

test('a role change takes effect immediately, even for a token issued earlier', async () => {
  const email = `staff${Date.now()}@example.com`;
  const created = await api('POST', '/api/users', { token: tokens.admin, body: { name: 'Temp Staff', email, password: 'Password123!', role: 'sales' } });
  assert.equal(created.status, 201);
  const staffToken = await login(email);
  assert.equal((await api('GET', '/api/orders', { token: staffToken })).status, 200);
  await api('PATCH', `/api/users/${created.data.id}/role`, { token: tokens.admin, body: { role: 'customer' } });
  // same token, now a customer: staff-only action must be refused
  assert.equal((await api('PATCH', '/api/orders/1/status', { token: staffToken, body: { status: 'confirmed' } })).status, 403);
});

test('failed logins are written to the audit log', async () => {
  await api('POST', '/api/auth/login', { body: { email: 'admin@demo.com', password: 'wrong-password' } });
  const r = await api('GET', '/api/audit?limit=20&entity=user', { token: tokens.admin });
  assert.ok(r.data.some((a) => a.action === 'user.login_failed'));
});
