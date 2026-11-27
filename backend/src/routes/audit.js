const express = require('express');
const { z } = require('zod');
const { query } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');

const router = express.Router();
router.use(authenticate, requireRole('admin'));

const listQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
  entity: z.string().trim().max(40).optional(),
});

router.get('/', validate(listQuery, 'query'), async (req, res, next) => {
  try {
    const { limit, offset, entity } = req.query;
    const { rows } = await query(
      `SELECT a.id, a.action, a.entity, a.entity_id, a.details, a.created_at, u.name AS user_name, u.role AS user_role
       FROM audit_logs a LEFT JOIN users u ON u.id = a.user_id
       WHERE ($1::text IS NULL OR a.entity = $1)
       ORDER BY a.id DESC LIMIT $2 OFFSET $3`,
      [entity || null, limit, offset]
    );
    res.json(rows);
  } catch (err) { next(err); }
});

module.exports = router;
