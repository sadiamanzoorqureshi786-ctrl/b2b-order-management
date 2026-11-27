const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { z } = require('zod');
const config = require('../config');
const { query, tx } = require('../db');
const { validate } = require('../middleware/validate');
const { authenticate } = require('../middleware/auth');
const { audit } = require('../utils/audit');
const ApiError = require('../utils/ApiError');

const router = express.Router();

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().toLowerCase().email().max(255),
  password: z.string().min(8, 'Password must be at least 8 characters').max(72, 'Password must be 72 characters or fewer'),
});
const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

const sign = (u) =>
  jwt.sign({ role: u.role, name: u.name }, config.jwtSecret, {
    subject: String(u.id),
    expiresIn: config.jwtExpiresIn,
  });

const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role });

// Public self-registration always creates a customer. Staff are created by an admin (see /users).
router.post('/register', validate(registerSchema), async (req, res, next) => {
  try {
    const { name, email, password } = req.body;
    const hash = await bcrypt.hash(password, 10);
    const user = await tx(async (c) => {
      const { rows } = await c.query(
        `INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,'customer')
         RETURNING id, name, email, role`,
        [name, email, hash]
      );
      await audit(c, { userId: rows[0].id, action: 'user.register', entity: 'user', entityId: rows[0].id });
      return rows[0];
    });
    res.status(201).json({ token: sign(user), user: publicUser(user) });
  } catch (err) {
    next(err.code === '23505' ? new ApiError(409, 'Email is already registered') : err);
  }
});

router.post('/login', validate(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const { rows } = await query('SELECT * FROM users WHERE email = $1', [email]);
    const user = rows[0];
    // Same message for unknown email and wrong password so accounts can't be probed.
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      await tx((c) => audit(c, { userId: user ? user.id : null, action: 'user.login_failed', entity: 'user',
        entityId: user ? user.id : null, details: { email } }));
      return next(new ApiError(401, 'Invalid email or password'));
    }
    await tx((c) => audit(c, { userId: user.id, action: 'user.login', entity: 'user', entityId: user.id }));
    res.json({ token: sign(user), user: publicUser(user) });
  } catch (err) {
    next(err);
  }
});

router.get('/me', authenticate, async (req, res, next) => {
  try {
    const { rows } = await query('SELECT id, name, email, role FROM users WHERE id = $1', [req.user.id]);
    if (!rows[0]) return next(new ApiError(401, 'User no longer exists'));
    res.json(rows[0]);
  } catch (err) {
    next(err);
  }
});

module.exports = router;
