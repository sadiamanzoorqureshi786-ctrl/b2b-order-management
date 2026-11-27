const jwt = require('jsonwebtoken');
const config = require('../config');
const { query } = require('../db');
const ApiError = require('../utils/ApiError');

// Verifies the token, then loads the user's CURRENT role from the database,
// so a role change or deleted account takes effect immediately instead of when the token expires.
async function authenticate(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next(new ApiError(401, 'Authentication required'));

  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    return next(new ApiError(401, 'Invalid or expired token'));
  }
  try {
    const { rows } = await query('SELECT id, name, role FROM users WHERE id = $1', [payload.sub]);
    if (!rows[0]) return next(new ApiError(401, 'Account no longer exists'));
    req.user = rows[0];
    next();
  } catch (err) {
    next(err);
  }
}

// Role-based access: allow only the listed roles.
const requireRole = (...roles) => (req, _res, next) =>
  roles.includes(req.user.role)
    ? next()
    : next(new ApiError(403, `Requires role: ${roles.join(' or ')}`));

module.exports = { authenticate, requireRole };
