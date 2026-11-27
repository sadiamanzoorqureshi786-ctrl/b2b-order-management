const express = require('express');
const { z } = require('zod');
const { query, tx } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { audit } = require('../utils/audit');
const { withStatus } = require('../utils/stock');
const ApiError = require('../utils/ApiError');

const router = express.Router();
router.use(authenticate);

const idParam = z.object({ id: z.coerce.number().int().positive() });
const listQuery = z.object({
  search: z.string().trim().max(100).optional(),
  includeInactive: z.enum(['true', 'false']).optional(),
});
const createSchema = z.object({
  sku: z.string().trim().min(2).max(40),
  name: z.string().trim().min(2).max(150),
  description: z.string().trim().max(1000).default(''),
  price_cents: z.number().int().min(0),
  stock: z.number().int().min(0).default(0),
});
const updateSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    description: z.string().trim().max(1000),
    price_cents: z.number().int().min(0),
    active: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, 'Provide at least one field to update');
const stockSchema = z.object({
  delta: z.number().int().refine((n) => n !== 0, 'Delta must not be 0'),
  reason: z.string().trim().min(2).max(200),
});

router.get('/', validate(listQuery, 'query'), async (req, res, next) => {
  try {
    const staff = req.user.role !== 'customer';
    const showInactive = staff && req.query.includeInactive === 'true';
    const { rows } = await query(
      `SELECT * FROM products
       WHERE ($1::boolean OR active = TRUE)
         AND ($2::text IS NULL OR name ILIKE '%' || $2 || '%' OR sku ILIKE '%' || $2 || '%')
       ORDER BY name`,
      [showInactive, req.query.search || null]
    );
    res.json(rows.map(withStatus));
  } catch (err) { next(err); }
});

router.get('/:id', validate(idParam, 'params'), async (req, res, next) => {
  try {
    const { rows } = await query('SELECT * FROM products WHERE id = $1', [req.params.id]);
    const p = rows[0];
    if (!p || (!p.active && req.user.role === 'customer')) throw new ApiError(404, 'Product not found');
    res.json(withStatus(p));
  } catch (err) { next(err); }
});

router.post('/', requireRole('admin'), validate(createSchema), async (req, res, next) => {
  try {
    const { sku, name, description, price_cents, stock } = req.body;
    const product = await tx(async (c) => {
      const { rows } = await c.query(
        `INSERT INTO products (sku,name,description,price_cents,stock) VALUES ($1,$2,$3,$4,$5) RETURNING *`,
        [sku, name, description, price_cents, stock]
      );
      await audit(c, { userId: req.user.id, action: 'product.create', entity: 'product', entityId: rows[0].id, details: { sku, stock } });
      return rows[0];
    });
    res.status(201).json(withStatus(product));
  } catch (err) {
    next(err.code === '23505' ? new ApiError(409, 'SKU already exists') : err);
  }
});

router.patch('/:id', requireRole('admin'), validate(idParam, 'params'), validate(updateSchema), async (req, res, next) => {
  try {
    const fields = Object.keys(req.body);
    const sets = fields.map((f, i) => `${f} = $${i + 1}`);
    const product = await tx(async (c) => {
      const { rows } = await c.query(
        `UPDATE products SET ${sets.join(', ')}, updated_at = now() WHERE id = $${fields.length + 1} RETURNING *`,
        [...fields.map((f) => req.body[f]), req.params.id]
      );
      if (!rows[0]) throw new ApiError(404, 'Product not found');
      await audit(c, { userId: req.user.id, action: 'product.update', entity: 'product', entityId: rows[0].id, details: req.body });
      return rows[0];
    });
    res.json(withStatus(product));
  } catch (err) { next(err); }
});

// Stock changes only through explicit adjustments, so every change has a reason in the audit log.
router.post('/:id/stock', requireRole('admin'), validate(idParam, 'params'), validate(stockSchema), async (req, res, next) => {
  try {
    const { delta, reason } = req.body;
    const product = await tx(async (c) => {
      const { rows } = await c.query('SELECT * FROM products WHERE id = $1 FOR UPDATE', [req.params.id]);
      if (!rows[0]) throw new ApiError(404, 'Product not found');
      if (rows[0].stock + delta < 0) throw new ApiError(409, `Cannot remove ${-delta}: only ${rows[0].stock} in stock`);
      const upd = await c.query(
        'UPDATE products SET stock = stock + $1, updated_at = now() WHERE id = $2 RETURNING *',
        [delta, req.params.id]
      );
      await audit(c, { userId: req.user.id, action: 'stock.adjust', entity: 'product', entityId: rows[0].id,
        details: { delta, reason, before: rows[0].stock, after: upd.rows[0].stock } });
      return upd.rows[0];
    });
    res.json(withStatus(product));
  } catch (err) { next(err); }
});

module.exports = router;
