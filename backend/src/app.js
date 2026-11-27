const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const config = require('./config');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();
app.disable('x-powered-by');
if (config.trustProxy) app.set('trust proxy', 1); // so rate limits see the real client IP behind nginx

app.use(helmet());
app.use(cors({ origin: config.corsOrigins }));
app.use(express.json({ limit: '100kb' }));

const limiter = (max, message) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: message },
    skip: () => !config.rateLimit.enabled,
  });
app.use('/api', limiter(config.rateLimit.apiMax, 'Too many requests. Wait a few minutes and try again.'));
const authLimiter = limiter(config.rateLimit.authMax, 'Too many sign-in attempts. Wait 15 minutes and try again.');
app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);

app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/users', require('./routes/users'));
app.use('/api/products', require('./routes/products'));
app.use('/api/cart', require('./routes/cart'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/invoices', require('./routes/invoices'));
app.use('/api/audit', require('./routes/audit'));

app.use(notFound);
app.use(errorHandler);

module.exports = app;
