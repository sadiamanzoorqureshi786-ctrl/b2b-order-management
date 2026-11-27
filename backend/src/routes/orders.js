const express = require('express');
const { z } = require('zod');
const config = require('../config');
const { query, tx } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { audit } = require('../utils/audit');
const ApiError = require('../utils/ApiError');

const router = express.Router();
router.use(authenticate);

const STATUSES = ['pending', 'confirmed', 'shipped', 'delivered', 'cancelled'];
// Allowed status moves. delivered and cancelled are final.
const TRANSITIONS = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['shipped', 'cancelled'],
  shipped: ['delivered'],
  delivered: [],
  cancelled: [],
};

const idParam = z.object({ id: z.coerce.number().int().positive() });
const listQuery = z.object({ status: z.enum(STATUSES).optional() });
const statusSchema = z.object({ status: z.enum(STATUSES) });

// Put stock back for every line of an order (used by cancellation).
async function restock(c, orderId) {
  const { rows } = await c.query(
    'SELECT product_id, quantity FROM order_items WHERE order_id = $1 ORDER BY product_id',
    [orderId]
  );
  for (const it of rows) {
    await c.query('UPDATE products SET stock = stock + $1, updated_at = now() WHERE id = $2', [it.quantity, it.product_id]);
  }
}

async function fetchOrder(id) {
  const o = await query(
    `SELECT o.*, u.name AS customer_name, u.email AS customer_email
     FROM orders o JOIN users u ON u.id = o.user_id WHERE o.id = $1`,
    [id]
  );
  if (!o.rows[0]) return null;
  const items = await query('SELECT * FROM order_items WHERE order_id = $1 ORDER BY id', [id]);
  const inv = await query('SELECT * FROM invoices WHERE order_id = $1', [id]);
  return { ...o.rows[0], items: items.rows, invoice: inv.rows[0] || null };
}

// Customer checkout: turns the cart into an order, reserves stock, issues the invoice. All-or-nothing.
router.post('/', requireRole('customer'), async (req, res, next) => {
  try {
    const orderId = await tx(async (c) => {
      const cart = await c.query(
        'SELECT product_id, quantity FROM cart_items WHERE user_id = $1 ORDER BY product_id',
        [req.user.id]
      );
      if (!cart.rowCount) throw new ApiError(400, 'Your cart is empty');

      // Lock product rows in id order so two concurrent checkouts can't oversell or deadlock.
      const ids = cart.rows.map((r) => r.product_id);
      const prods = await c.query('SELECT * FROM products WHERE id = ANY($1) ORDER BY id FOR UPDATE', [ids]);
      const byId = new Map(prods.rows.map((p) => [p.id, p]));

      const problems = [];
      for (const line of cart.rows) {
        const p = byId.get(line.product_id);
        if (!p || !p.active) problems.push({ productId: line.product_id, issue: 'unavailable' });
        else if (p.stock < line.quantity)
          problems.push({ productId: p.id, name: p.name, requested: line.quantity, available: p.stock, issue: 'insufficient_stock' });
      }
      if (problems.length) throw new ApiError(409, 'Some items cannot be fulfilled', problems);

      const subtotal = cart.rows.reduce((s, l) => s + byId.get(l.product_id).price_cents * l.quantity, 0);
      const tax = Math.round(subtotal * config.taxRate);
      const total = subtotal + tax;

      const order = await c.query(
        'INSERT INTO orders (user_id, total_cents) VALUES ($1,$2) RETURNING id',
        [req.user.id, total]
      );
      const id = order.rows[0].id;

      for (const l of cart.rows) {
        const p = byId.get(l.product_id);
        await c.query(
          `INSERT INTO order_items (order_id, product_id, product_name, unit_price_cents, quantity)
           VALUES ($1,$2,$3,$4,$5)`,
          [id, p.id, p.name, p.price_cents, l.quantity]
        );
        await c.query('UPDATE products SET stock = stock - $1, updated_at = now() WHERE id = $2', [l.quantity, p.id]);
      }

      const number = `INV-${new Date().getFullYear()}-${String(id).padStart(6, '0')}`;
      await c.query(
        `INSERT INTO invoices (order_id, invoice_number, subtotal_cents, tax_cents, total_cents)
         VALUES ($1,$2,$3,$4,$5)`,
        [id, number, subtotal, tax, total]
      );
      await c.query('DELETE FROM cart_items WHERE user_id = $1', [req.user.id]);
      await audit(c, { userId: req.user.id, action: 'order.create', entity: 'order', entityId: id,
        details: { items: cart.rowCount, total_cents: total, invoice: number } });
      return id;
    });
    res.status(201).json(await fetchOrder(orderId));
  } catch (err) { next(err); }
});

router.get('/', validate(listQuery, 'query'), async (req, res, next) => {
  try {
    const own = req.user.role === 'customer';
    const { rows } = await query(
      `SELECT o.id, o.status, o.total_cents, o.created_at, u.name AS customer_name,
              (SELECT COALESCE(SUM(quantity),0)::int FROM order_items WHERE order_id = o.id) AS units
       FROM orders o JOIN users u ON u.id = o.user_id
       WHERE ($1::int IS NULL OR o.user_id = $1) AND ($2::text IS NULL OR o.status = $2)
       ORDER BY o.created_at DESC, o.id DESC`,
      [own ? req.user.id : null, req.query.status || null]
    );
    res.json(rows);
  } catch (err) { next(err); }
});

router.get('/:id', validate(idParam, 'params'), async (req, res, next) => {
  try {
    const order = await fetchOrder(req.params.id);
    // Customers get 404 (not 403) for other people's orders so IDs can't be probed.
    if (!order || (req.user.role === 'customer' && order.user_id !== req.user.id)) throw new ApiError(404, 'Order not found');
    res.json(order);
  } catch (err) { next(err); }
});

// Staff move orders through the workflow.
router.patch('/:id/status', requireRole('admin', 'sales'), validate(idParam, 'params'), validate(statusSchema), async (req, res, next) => {
  try {
    const { status } = req.body;
    await tx(async (c) => {
      const cur = await c.query('SELECT * FROM orders WHERE id = $1 FOR UPDATE', [req.params.id]);
      const order = cur.rows[0];
      if (!order) throw new ApiError(404, 'Order not found');
      if (!TRANSITIONS[order.status].includes(status))
        throw new ApiError(409, `Cannot change order from ${order.status} to ${status}`);
      if (status === 'cancelled') await restock(c, order.id);
      await c.query('UPDATE orders SET status = $1, updated_at = now() WHERE id = $2', [status, order.id]);
      await audit(c, { userId: req.user.id, action: 'order.status', entity: 'order', entityId: order.id,
        details: { from: order.status, to: status } });
    });
    res.json(await fetchOrder(req.params.id));
  } catch (err) { next(err); }
});

// Customers can cancel their own order while it is still pending.
router.post('/:id/cancel', requireRole('customer'), validate(idParam, 'params'), async (req, res, next) => {
  try {
    await tx(async (c) => {
      const cur = await c.query('SELECT * FROM orders WHERE id = $1 AND user_id = $2 FOR UPDATE', [req.params.id, req.user.id]);
      const order = cur.rows[0];
      if (!order) throw new ApiError(404, 'Order not found');
      if (order.status !== 'pending') throw new ApiError(409, `Only pending orders can be cancelled (this one is ${order.status})`);
      await restock(c, order.id);
      await c.query("UPDATE orders SET status = 'cancelled', updated_at = now() WHERE id = $1", [order.id]);
      await audit(c, { userId: req.user.id, action: 'order.cancel', entity: 'order', entityId: order.id, details: { from: 'pending' } });
    });
    res.json(await fetchOrder(req.params.id));
  } catch (err) { next(err); }
});

module.exports = router;
