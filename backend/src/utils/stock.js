const config = require('../config');

function stockStatus(stock) {
  if (stock <= 0) return 'out_of_stock';
  if (stock <= config.lowStockThreshold) return 'low_stock';
  return 'in_stock';
}

const withStatus = (p) => ({ ...p, stock_status: stockStatus(p.stock) });

module.exports = { stockStatus, withStatus };
