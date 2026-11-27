import { useEffect, useState } from 'react';
import { api, money } from '../api.js';

const LABEL = { in_stock: 'In stock', low_stock: 'Low stock', out_of_stock: 'Out of stock' };

export function StockBar({ stock, status }) {
  const fill = Math.min(stock, 50) / 50;
  return (
    <div className={`stock ${status}`}>
      <div className="stock-track"><div className="stock-fill" style={{ width: `${Math.max(fill * 100, stock > 0 ? 6 : 0)}%` }} /></div>
      <span>{LABEL[status]} · {stock}</span>
    </div>
  );
}

export default function Catalog({ user, onCartChange }) {
  const [products, setProducts] = useState([]);
  const [search, setSearch] = useState('');
  const [qty, setQty] = useState({});
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const isCustomer = user.role === 'customer';

  useEffect(() => {
    const t = setTimeout(() => {
      api('GET', `/products?search=${encodeURIComponent(search)}`).then(setProducts).catch((e) => setError(e.message));
    }, 200);
    return () => clearTimeout(t);
  }, [search]);

  async function add(p) {
    setMsg(''); setError('');
    try {
      const cart = await api('GET', '/cart');
      const existing = cart.items.find((i) => i.product_id === p.id)?.quantity || 0;
      await api('PUT', '/cart/items', { productId: p.id, quantity: existing + (qty[p.id] || 1) });
      setMsg(`Added ${qty[p.id] || 1} × ${p.name} to your cart.`);
      onCartChange();
    } catch (e) { setError(e.message); }
  }

  return (
    <section>
      <header className="page-head">
        <h2>Catalog</h2>
        <input className="search" placeholder="Search by name or SKU" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search products" />
      </header>
      {msg && <p className="notice" role="status">{msg}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <table className="table">
        <thead><tr><th>Product</th><th className="num">Unit price</th><th>Availability</th>{isCustomer && <th>Order</th>}</tr></thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id}>
              <td><strong>{p.name}</strong><div className="muted small">{p.sku}</div></td>
              <td className="num">{money(p.price_cents)}</td>
              <td><StockBar stock={p.stock} status={p.stock_status} /></td>
              {isCustomer && (
                <td className="order-cell">
                  <input type="number" min="1" max={p.stock} value={qty[p.id] || 1} disabled={p.stock === 0}
                    onChange={(e) => setQty({ ...qty, [p.id]: Math.max(1, Number(e.target.value)) })} aria-label={`Quantity for ${p.name}`} />
                  <button className="primary small" disabled={p.stock === 0} onClick={() => add(p)}>Add to cart</button>
                </td>
              )}
            </tr>
          ))}
          {!products.length && <tr><td colSpan="4" className="empty">No products match “{search}”. Try a different name or SKU.</td></tr>}
        </tbody>
      </table>
    </section>
  );
}
