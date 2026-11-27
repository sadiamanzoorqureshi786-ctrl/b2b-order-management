const KEY = 'orderdesk_token';
export const getToken = () => localStorage.getItem(KEY);
export const setToken = (t) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY));

export const money = (cents) => `$${(cents / 100).toFixed(2)}`;
export const when = (iso) => new Date(iso).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

// Throws an Error whose message is the API's error text (plus field details when present).
export async function api(method, path, body) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'Content-Type': 'application/json', ...(getToken() ? { Authorization: `Bearer ${getToken()}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const detail = Array.isArray(data.details)
      ? ' ' + data.details.map((d) => d.message || `${d.name || d.productId}: ${d.issue}`).join('; ')
      : '';
    const err = new Error((data.error || `Request failed (${res.status})`) + detail);
    err.status = res.status;
    throw err;
  }
  return data;
}
