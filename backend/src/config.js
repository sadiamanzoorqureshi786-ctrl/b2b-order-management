require('dotenv').config();

const config = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 4000),
  databaseUrl:
    process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/orders',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '8h',
  taxRate: Number(process.env.TAX_RATE || 0.1),
  lowStockThreshold: Number(process.env.LOW_STOCK_THRESHOLD || 10),
  // Demo accounts and sample products. Set SEED_DEMO_DATA=false for any real deployment.
  seedDemoData: process.env.SEED_DEMO_DATA !== 'false',
  seedPassword: process.env.SEED_PASSWORD || 'Password123!',
  // Only these browser origins may call the API from another site.
  corsOrigins: (process.env.CORS_ORIGIN || 'http://localhost:5173,http://localhost:8080')
    .split(',').map((s) => s.trim()).filter(Boolean),
  trustProxy: process.env.TRUST_PROXY === 'true', // true when running behind nginx
  rateLimit: {
    enabled: process.env.RATE_LIMIT_DISABLED !== 'true',
    apiMax: Number(process.env.RATE_LIMIT_API_MAX || 300),   // requests per 15 min per IP
    authMax: Number(process.env.RATE_LIMIT_AUTH_MAX || 20),  // sign-in/register attempts per 15 min per IP
  },
};

if (config.nodeEnv === 'production' && config.jwtSecret === 'dev-only-change-me') {
  throw new Error('JWT_SECRET must be set in production');
}

module.exports = config;
