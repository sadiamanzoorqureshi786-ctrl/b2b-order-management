const express = require('express');
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const { query, tx } = require('../db');
const { authenticate, requireRole } = require('../middleware/auth');
const { validate } = require('../middleware/validate');
const { audit } = require('../utils/audit');
const ApiError = require('../utils/ApiError');

const router = express.Router();
router.use(authenticate, requireRole('admin'));

const createSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(8).max(72),
  role: z.enum(['admin', 'sales', 'customer']),
});
const idParam = z.object({ id: z.coerce.number().int().positive() });
const roleSchema = z.object({ role: z.enum(['admin', 'sales', 'customer']) });

router.get('/', async (_req, res, next) => {
  try {
    const { rows } = await query('SELECT id, name, email, role, created_at FROM users ORDER BY id');
    res.json(rows);
  } catch (err) { next(err); }
});

router.post('/', validate(createSchema), async (req, res, next) => {
  try {
    const { name, email, password, role } = req.body;
    const hash = await bcrypt.hash(password, 10);
    const user = await tx(async (c) => {
      const { rows } = await c.query(
        `INSERT INTO users (name,email,password_hash,role) VALUES ($1,$2,$3,$4)
         RETURNING id,name,email,role,created_at`,
        [name, email, hash, role]
      );
      await audit(c, { userId: req.user.id, action: 'user.create', entity: 'user', entityId: rows[0].id, details: { role } });
      return rows[0];
    });
    res.status(201).json(user);
  } catch (err) {
    next(err.code === '23505' ? new ApiError(409, 'Email is already registered') : err);
  }
});

router.patch('/:id/role', validate(idParam, 'params'), validate(roleSchema), async (req, res, next) => {
  try {
    if (req.params.id === req.user.id) throw new ApiError(400, 'You cannot change your own role');
    const user = await tx(async (c) => {
      const { rows } = await c.query(
        'UPDATE users SET role = $1 WHERE id = $2 RETURNING id,name,email,role',
        [req.body.role, req.params.id]
      );
      if (!rows[0]) throw new ApiError(404, 'User not found');
      await audit(c, { userId: req.user.id, action: 'user.role_change', entity: 'user', entityId: rows[0].id, details: { role: req.body.role } });
      return rows[0];
    });
    res.json(user);
  } catch (err) { next(err); }
});

module.exports = router;
