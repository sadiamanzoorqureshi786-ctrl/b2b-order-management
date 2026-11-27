const bcrypt = require('bcryptjs');
const { pool } = require('./db');
const config = require('./config');

const USERS = [
  ['Admin User', 'admin@demo.com', 'admin'],
  ['Sales Rep', 'sales@demo.com', 'sales'],
  ['Demo Customer', 'customer@demo.com', 'customer'],
];

const PRODUCTS = [
  ['PKG-001', 'Corrugated Box 12x12x12 (bundle of 25)', 2450, 120],
  ['PKG-002', 'Stretch Wrap Roll 18in', 1890, 60],
  ['PKG-003', 'Packing Tape 48mm (36 rolls)', 5400, 40],
  ['PKG-004', 'Bubble Wrap 12in x 100ft', 2975, 8],
  ['SAF-001', 'Safety Gloves, Nitrile (box of 100)', 1650, 75],
  ['SAF-002', 'Hi-Vis Vest, Class 2', 1200, 5],
  ['SAF-003', 'Safety Goggles (pack of 12)', 3300, 0],
  ['OFF-001', 'Copy Paper A4, 5 reams', 2250, 200],
  ['OFF-002', 'Thermal Label Roll 4x6 (12 rolls)', 6800, 30],
  ['CLN-001', 'Industrial Degreaser 5L', 3100, 22],
  ['CLN-002', 'Microfibre Cloths (pack of 50)', 1450, 90],
  ['PLT-001', 'Wooden Pallet 1200x1000', 1800, 15],
];

async function seed() {
  if (!config.seedDemoData) return console.log('seed skipped (SEED_DEMO_DATA=false)');
  const hash = await bcrypt.hash(config.seedPassword, 10);
  for (const [name, email, role] of USERS) {
    await pool.query(
      `INSERT INTO users (name, email, password_hash, role) VALUES ($1,$2,$3,$4)
       ON CONFLICT (email) DO NOTHING`,
      [name, email, hash, role]
    );
  }
  for (const [sku, name, price, stock] of PRODUCTS) {
    await pool.query(
      `INSERT INTO products (sku, name, price_cents, stock) VALUES ($1,$2,$3,$4)
       ON CONFLICT (sku) DO NOTHING`,
      [sku, name, price, stock]
    );
  }
  console.log('seed complete');
}

module.exports = { seed };

if (require.main === module) {
  seed()
    .then(() => pool.end())
    .catch((err) => { console.error(err); process.exit(1); });
}
