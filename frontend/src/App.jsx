import { useEffect, useState } from 'react';
import { api, getToken, setToken } from './api.js';
import Catalog from './pages/Catalog.jsx';
import Cart from './pages/Cart.jsx';
import Orders from './pages/Orders.jsx';
import Admin from './pages/Admin.jsx';

function AuthScreen({ onAuthed }) {
  const [mode, setMode] = useState('login');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState('');
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    try {
      const path = mode === 'login' ? '/auth/login' : '/auth/register';
      const body = mode === 'login' ? { email: form.email, password: form.password } : form;
      const { token, user } = await api('POST', path, body);
      setToken(token);
      onAuthed(user);
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="auth">
      <form onSubmit={submit} className="auth-card">
        <h1>Order Desk</h1>
        <p className="muted">{mode === 'login' ? 'Sign in to place and track orders.' : 'Create a customer account.'}</p>
        {mode === 'register' && (
          <label>Company or contact name<input value={form.name} onChange={set('name')} required /></label>
        )}
        <label>Email<input type="email" value={form.email} onChange={set('email')} required /></label>
        <label>Password<input type="password" value={form.password} onChange={set('password')} required minLength={mode === 'register' ? 8 : 1} /></label>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="primary">{mode === 'login' ? 'Sign in' : 'Create account'}</button>
        <button type="button" className="link" onClick={() => { setMode(mode === 'login' ? 'register' : 'login'); setError(''); }}>
          {mode === 'login' ? 'New customer? Create an account' : 'Have an account? Sign in'}
        </button>
        {mode === 'login' && (
          <p className="hint">Demo logins: admin@demo.com, sales@demo.com, customer@demo.com (password Password123!)</p>
        )}
      </form>
    </main>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [ready, setReady] = useState(false);
  const [page, setPage] = useState('catalog');
  const [cartCount, setCartCount] = useState(0);

  useEffect(() => {
    if (!getToken()) return setReady(true);
    api('GET', '/auth/me').then(setUser).catch(() => setToken(null)).finally(() => setReady(true));
  }, []);

  const refreshCart = () =>
    user?.role === 'customer' && api('GET', '/cart').then((c) => setCartCount(c.items.length)).catch(() => {});
  useEffect(() => { refreshCart(); }, [user]); // eslint-disable-line

  if (!ready) return null;
  if (!user) return <AuthScreen onAuthed={(u) => { setUser(u); setPage('catalog'); }} />;

  const pages = [
    ['catalog', 'Catalog'],
    ...(user.role === 'customer' ? [['cart', `Cart${cartCount ? ` (${cartCount})` : ''}`]] : []),
    ['orders', user.role === 'customer' ? 'My orders' : 'All orders'],
    ...(user.role === 'admin' ? [['admin', 'Admin']] : []),
  ];

  return (
    <div className="shell">
      <nav className="rail" aria-label="Main">
        <div className="brand">Order Desk</div>
        {pages.map(([id, label]) => (
          <button key={id} className={page === id ? 'nav active' : 'nav'} onClick={() => setPage(id)}>{label}</button>
        ))}
        <div className="who">
          <strong>{user.name}</strong>
          <span>{user.role}</span>
          <button className="link light" onClick={() => { setToken(null); setUser(null); }}>Sign out</button>
        </div>
      </nav>
      <main className="content">
        {page === 'catalog' && <Catalog user={user} onCartChange={refreshCart} />}
        {page === 'cart' && <Cart onChange={refreshCart} onOrdered={() => setPage('orders')} />}
        {page === 'orders' && <Orders user={user} />}
        {page === 'admin' && <Admin currentUser={user} />}
      </main>
    </div>
  );
}
