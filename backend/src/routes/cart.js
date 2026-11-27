const express = require('express');
const { z } = require('zod');
const { query } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { stockStatus } = require('../utils/stock');
const ApiError = require('../utils/ApiError');

const router = express.Router();
router.use(authenticate, requireRole('customer'));

const itemSchema = z.object({
  productId: z.number().int().positive(),
  quantity: z.number().int().min(0).max(10000), // 0 removes the line
});
const pidParam = z.object({ productId: z.coerce.number().int().positive() });

async function loadCart(userId) {
  const { rows } = await query(
    `SELECT p.id AS product_id, p.sku, p.name, p.price_cents, p.stock, p.active, ci.quantity
     FROM cart_items ci JOIN products p ON p.id = ci.product_id
     WHERE ci.user_id = $1 ORDER BY p.name`,
    [userId]
  );
  const items = rows.map((r) => ({
    ...r,
    line_total_cents: r.price_cents * r.quantity,
    stock_status: stockStatus(r.stock),
    // Flag lines that can no longer be fulfilled so the UI can warn before checkout.
    problem: !r.active ? 'unavailable' : r.quantity > r.stock ? 'insufficient_stock' : null,
  }));
  return { items, subtotal_cents: items.reduce((s, i) => s + i.line_total_cents, 0) };
}

router.get('/', async (req, res, next) => {
  try { res.json(await loadCart(req.user.id)); } catch (err) { next(err); }
});

router.put('/items', validate(itemSchema), async (req, res, next) => {
  try {
    const { productId, quantity } = req.body;
    if (quantity === 0) {
      await query('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [req.user.id, productId]);
      return res.json(await loadCart(req.user.id));
    }
    const { rows } = await query('SELECT active, stock FROM products WHERE id = $1', [productId]);
    if (!rows[0] || !rows[0].active) throw new ApiError(404, 'Product not found');
    if (quantity > rows[0].stock) throw new ApiError(409, `Only ${rows[0].stock} in stock`);
    await query(
      `INSERT INTO cart_items (user_id, product_id, quantity) VALUES ($1,$2,$3)
       ON CONFLICT (user_id, product_id) DO UPDATE SET quantity = EXCLUDED.quantity`,
      [req.user.id, productId, quantity]
    );
    res.json(await loadCart(req.user.id));
  } catch (err) { next(err); }
});

router.delete('/items/:productId', validate(pidParam, 'params'), async (req, res, next) => {
  try {
    await query('DELETE FROM cart_items WHERE user_id = $1 AND product_id = $2', [req.user.id, req.params.productId]);
    res.json(await loadCart(req.user.id));
  } catch (err) { next(err); }
});

module.exports = router;
