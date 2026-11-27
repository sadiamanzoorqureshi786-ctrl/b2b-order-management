const express = require('express');
const { query } = require('../db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate);

// Customers see only their invoices; staff see all.
router.get('/', async (req, res, next) => {
  try {
    const own = req.user.role === 'customer';
    const { rows } = await query(
      `SELECT i.*, o.status AS order_status, u.name AS customer_name
       FROM invoices i JOIN orders o ON o.id = i.order_id JOIN users u ON u.id = o.user_id
       WHERE ($1::int IS NULL OR o.user_id = $1)
       ORDER BY i.issued_at DESC`,
      [own ? req.user.id : null]
    );
    res.json(rows);
  } catch (err) { next(err); }
});

module.exports = router;
