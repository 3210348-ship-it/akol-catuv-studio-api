/* Minimal hash router. */
export function navigate(path, { replace = false } = {}) {
  const target = `#${path}`;
  if (location.hash === target) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return;
  }
  if (replace) history.replaceState(null, '', target);
  else location.hash = target;
  if (replace) window.dispatchEvent(new HashChangeEvent('hashchange'));
}

export function parseRoute() {
  const raw = (location.hash || '').replace(/^#/, '');
  const [pathPart, queryPart] = raw.split('?');
  const parts = (pathPart || '/dashboard').split('/').filter(Boolean);
  const query = Object.fromEntries(new URLSearchParams(queryPart || ''));
  return { path: '/' + (parts[0] || 'dashboard'), params: parts.slice(1), query, full: raw || '/dashboard' };
}
