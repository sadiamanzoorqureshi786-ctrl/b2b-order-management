import { useEffect, useState } from 'react';
import { api, money, when } from '../api.js';

const NEXT = { pending: ['confirmed', 'cancelled'], confirmed: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: [], cancelled: [] };
const ACTION = { confirmed: 'Confirm order', shipped: 'Mark shipped', delivered: 'Mark delivered', cancelled: 'Cancel order' };

export default function Orders({ user }) {
  const [orders, setOrders] = useState([]);
  const [filter, setFilter] = useState('');
  const [open, setOpen] = useState(null);
  const [error, setError] = useState('');
  const staff = user.role !== 'customer';

  const load = () =>
    api('GET', `/orders${filter ? `?status=${filter}` : ''}`).then(setOrders).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [filter]); // eslint-disable-line

  async function view(id) {
    setError('');
    try { setOpen(await api('GET', `/orders/${id}`)); } catch (e) { setError(e.message); }
  }

  async function act(fn) {
    setError('');
    try { const o = await fn(); setOpen(o); load(); } catch (e) { setError(e.message); }
  }

  return (
    <section>
      <header className="page-head">
        <h2>{staff ? 'All orders' : 'My orders'}</h2>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Filter by status">
          <option value="">All statuses</option>
          {Object.keys(NEXT).map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </header>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="split">
        <table className="table">
          <thead><tr><th>Order</th>{staff && <th>Customer</th>}<th>Placed</th><th className="num">Total</th><th>Status</th></tr></thead>
          <tbody>
            {orders.map((o) => (
              <tr key={o.id} className={open?.id === o.id ? 'selected clickable' : 'clickable'} onClick={() => view(o.id)}>
                <td><button className="link" onClick={() => view(o.id)}>#{o.id}</button></td>
                {staff && <td>{o.customer_name}</td>}
                <td>{when(o.created_at)}</td>
                <td className="num">{money(o.total_cents)}</td>
                <td><span className={`pill ${o.status}`}>{o.status}</span></td>
              </tr>
            ))}
            {!orders.length && <tr><td colSpan="5" className="empty">No orders yet{filter ? ` with status “${filter}”` : ''}.</td></tr>}
          </tbody>
        </table>

        {open && (
          <aside className="detail" aria-label={`Order ${open.id} details`}>
            <h3>Order #{open.id} <span className={`pill ${open.status}`}>{open.status}</span></h3>
            <p className="muted small">{open.customer_name} · {when(open.created_at)}</p>
            <table className="table compact">
              <thead><tr><th>Item</th><th className="num">Qty</th><th className="num">Total</th></tr></thead>
              <tbody>
                {open.items.map((i) => (
                  <tr key={i.id}><td>{i.product_name}</td><td className="num">{i.quantity}</td><td className="num">{money(i.unit_price_cents * i.quantity)}</td></tr>
                ))}
              </tbody>
            </table>
            {open.invoice && (
              <div className="invoice">
                <strong>Invoice {open.invoice.invoice_number}</strong>
                <div><span>Subtotal</span><span>{money(open.invoice.subtotal_cents)}</span></div>
                <div><span>Tax</span><span>{money(open.invoice.tax_cents)}</span></div>
                <div className="total"><span>Total due</span><span>{money(open.invoice.total_cents)}</span></div>
              </div>
            )}
            <div className="actions">
              {staff && NEXT[open.status].map((s) => (
                <button key={s} className={s === 'cancelled' ? 'danger' : 'primary'}
                  onClick={() => act(() => api('PATCH', `/orders/${open.id}/status`, { status: s }))}>{ACTION[s]}</button>
              ))}
              {!staff && open.status === 'pending' && (
                <button className="danger" onClick={() => act(() => api('POST', `/orders/${open.id}/cancel`))}>Cancel order</button>
              )}
            </div>
          </aside>
        )}
      </div>
    </section>
  );
}
