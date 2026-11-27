import { useEffect, useState } from 'react';
import { api, money } from '../api.js';

export default function Cart({ onChange, onOrdered }) {
  const [cart, setCart] = useState({ items: [], subtotal_cents: 0 });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api('GET', '/cart').then((c) => { setCart(c); onChange(); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line

  async function setQty(productId, quantity) {
    setError('');
    try { setCart(await api('PUT', '/cart/items', { productId, quantity })); onChange(); }
    catch (e) { setError(e.message); }
  }

  async function checkout() {
    setBusy(true); setError('');
    try { await api('POST', '/orders'); onChange(); onOrdered(); }
    catch (e) { setError(e.message); load(); }
    finally { setBusy(false); }
  }

  const blocked = cart.items.some((i) => i.problem);

  return (
    <section>
      <header className="page-head"><h2>Cart</h2></header>
      {error && <p className="error" role="alert">{error}</p>}
      {!cart.items.length ? (
        <p className="empty">Your cart is empty. Add products from the catalog to start an order.</p>
      ) : (
        <>
          <table className="table">
            <thead><tr><th>Product</th><th className="num">Unit price</th><th>Quantity</th><th className="num">Line total</th><th /></tr></thead>
            <tbody>
              {cart.items.map((i) => (
                <tr key={i.product_id}>
                  <td><strong>{i.name}</strong><div className="muted small">{i.sku}</div>
                    {i.problem === 'insufficient_stock' && <div className="error small">Only {i.stock} left. Lower the quantity to continue.</div>}
                    {i.problem === 'unavailable' && <div className="error small">No longer available. Remove it to continue.</div>}
                  </td>
                  <td className="num">{money(i.price_cents)}</td>
                  <td><input type="number" min="1" value={i.quantity} onChange={(e) => setQty(i.product_id, Number(e.target.value))} aria-label={`Quantity for ${i.name}`} /></td>
                  <td className="num">{money(i.line_total_cents)}</td>
                  <td><button className="link" onClick={() => setQty(i.product_id, 0)}>Remove</button></td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="summary">
            <div><span>Subtotal</span><strong>{money(cart.subtotal_cents)}</strong></div>
            <p className="muted small">Tax is added on the invoice when you place the order.</p>
            <button className="primary" disabled={busy || blocked} onClick={checkout}>Place order</button>
          </div>
        </>
      )}
    </section>
  );
}
