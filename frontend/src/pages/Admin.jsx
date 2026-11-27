import { useEffect, useState } from 'react';
import { api, money, when } from '../api.js';
import { StockBar } from './Catalog.jsx';

function Products() {
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState({ sku: '', name: '', price: '', stock: '0' });
  const [error, setError] = useState('');
  const load = () => api('GET', '/products?includeInactive=true').then(setProducts).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const run = async (fn) => { setError(''); try { await fn(); await load(); } catch (e) { setError(e.message); } };

  const create = (e) => {
    e.preventDefault();
    run(async () => {
      await api('POST', '/products', { sku: form.sku, name: form.name, price_cents: Math.round(Number(form.price) * 100), stock: Number(form.stock) });
      setForm({ sku: '', name: '', price: '', stock: '0' });
    });
  };
  const adjust = (p) => {
    const delta = Number(window.prompt(`Adjust stock for ${p.name} (current ${p.stock}). Use a negative number to remove.`));
    if (!delta) return;
    const reason = window.prompt('Reason for this adjustment (saved in the audit log):');
    if (!reason) return;
    run(() => api('POST', `/products/${p.id}/stock`, { delta, reason }));
  };
  const reprice = (p) => {
    const v = window.prompt(`New unit price for ${p.name} (in dollars)`, (p.price_cents / 100).toFixed(2));
    if (v === null || Number.isNaN(Number(v))) return;
    run(() => api('PATCH', `/products/${p.id}`, { price_cents: Math.round(Number(v) * 100) }));
  };

  return (
    <>
      <form className="inline-form" onSubmit={create}>
        <input placeholder="SKU" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} required aria-label="SKU" />
        <input placeholder="Product name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required aria-label="Product name" />
        <input type="number" step="0.01" min="0" placeholder="Price ($)" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} required aria-label="Price in dollars" />
        <input type="number" min="0" placeholder="Opening stock" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} aria-label="Opening stock" />
        <button className="primary">Add product</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      <table className="table">
        <thead><tr><th>Product</th><th className="num">Price</th><th>Stock</th><th>Listing</th><th /></tr></thead>
        <tbody>
          {products.map((p) => (
            <tr key={p.id} className={p.active ? '' : 'dim'}>
              <td><strong>{p.name}</strong><div className="muted small">{p.sku}</div></td>
              <td className="num">{money(p.price_cents)}</td>
              <td><StockBar stock={p.stock} status={p.stock_status} /></td>
              <td>{p.active ? 'Listed' : 'Hidden'}</td>
              <td className="row-actions">
                <button className="link" onClick={() => adjust(p)}>Adjust stock</button>
                <button className="link" onClick={() => reprice(p)}>Change price</button>
                <button className="link" onClick={() => run(() => api('PATCH', `/products/${p.id}`, { active: !p.active }))}>{p.active ? 'Hide' : 'List'}</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Users({ currentUser }) {
  const [users, setUsers] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', password: '', role: 'sales' });
  const [error, setError] = useState('');
  const load = () => api('GET', '/users').then(setUsers).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);
  const run = async (fn) => { setError(''); try { await fn(); await load(); } catch (e) { setError(e.message); } };

  return (
    <>
      <form className="inline-form" onSubmit={(e) => { e.preventDefault(); run(async () => { await api('POST', '/users', form); setForm({ ...form, name: '', email: '', password: '' }); }); }}>
        <input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required aria-label="Name" />
        <input type="email" placeholder="Email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required aria-label="Email" />
        <input type="password" placeholder="Temporary password" minLength={8} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required aria-label="Temporary password" />
        <select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} aria-label="Role">
          <option value="sales">sales</option><option value="admin">admin</option><option value="customer">customer</option>
        </select>
        <button className="primary">Create user</button>
      </form>
      {error && <p className="error" role="alert">{error}</p>}
      <table className="table">
        <thead><tr><th>Name</th><th>Email</th><th>Role</th><th>Joined</th></tr></thead>
        <tbody>
          {users.map((u) => (
            <tr key={u.id}>
              <td>{u.name}</td><td>{u.email}</td>
              <td>
                <select value={u.role} disabled={u.id === currentUser.id} aria-label={`Role for ${u.name}`}
                  onChange={(e) => run(() => api('PATCH', `/users/${u.id}/role`, { role: e.target.value }))}>
                  <option>admin</option><option>sales</option><option>customer</option>
                </select>
              </td>
              <td>{when(u.created_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function Audit() {
  const [rows, setRows] = useState([]);
  const [entity, setEntity] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    api('GET', `/audit?limit=100${entity ? `&entity=${entity}` : ''}`).then(setRows).catch((e) => setError(e.message));
  }, [entity]);

  return (
    <>
      <select value={entity} onChange={(e) => setEntity(e.target.value)} aria-label="Filter by record type">
        <option value="">All records</option><option value="order">Orders</option><option value="product">Products</option><option value="user">Users</option>
      </select>
      {error && <p className="error" role="alert">{error}</p>}
      <table className="table">
        <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Record</th><th>Details</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td>{when(r.created_at)}</td>
              <td>{r.user_name || 'deleted user'}<div className="muted small">{r.user_role}</div></td>
              <td>{r.action}</td>
              <td>{r.entity}{r.entity_id ? ` #${r.entity_id}` : ''}</td>
              <td className="small mono">{JSON.stringify(r.details)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export default function Admin({ currentUser }) {
  const [tab, setTab] = useState('products');
  return (
    <section>
      <header className="page-head"><h2>Admin</h2></header>
      <div className="tabs" role="tablist">
        {[['products', 'Products & stock'], ['users', 'Users'], ['audit', 'Activity log']].map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'tab active' : 'tab'} onClick={() => setTab(id)}>{label}</button>
        ))}
      </div>
      {tab === 'products' && <Products />}
      {tab === 'users' && <Users currentUser={currentUser} />}
      {tab === 'audit' && <Audit />}
    </section>
  );
}
