// MyCampusCircle · 极简 hash 路由（A5 维护）
// 页面模块契约：export default { render(ctx), unmount? }
// ctx = { params, query, path, navigate, api, store }

export function createRouter({ routes, view, fallback, onChange }) {
  let current = null;
  let currentPath = '';

  function parseHash() {
    const raw = location.hash.replace(/^#/, '') || '/';
    const [pathPart, queryPart] = raw.split('?');
    return {
      path: pathPart || '/',
      query: Object.fromEntries(new URLSearchParams(queryPart || '')),
    };
  }

  function matchRoute(path) {
    for (const route of routes) {
      const keys = [];
      const pattern = route.path.replace(/:[a-zA-Z]+/g, (m) => {
        keys.push(m.slice(1));
        return '([^/]+)';
      });
      const re = new RegExp(`^${pattern}$`);
      const m = re.exec(path);
      if (m) {
        const params = {};
        keys.forEach((k, i) => {
          params[k] = decodeURIComponent(m[i + 1]);
        });
        return { route, params };
      }
    }
    return null;
  }

  async function render() {
    const { path, query } = parseHash();
    const matched = matchRoute(path);
    if (!matched) {
      if (fallback) await fallback({ view, navigate, query, path });
      return;
    }
    if (typeof current?.unmount === 'function') {
      try {
        current.unmount();
      } catch (err) {
        console.warn('[mcc:router] unmount failed', err);
      }
    }
    const ctx = {
      params: matched.params,
      query,
      path,
      navigate,
      api: window.MCC?.api,
      store: window.MCC?.store,
    };
    view.innerHTML = '';
    view.className = 'mcc-view';
    try {
      const page = await matched.route.page();
      current = page?.default || page;
      await current.render({ ...ctx, el: view });
      window.scrollTo({ top: 0 });
      if (onChange) onChange({ path, route: matched.route });
    } catch (err) {
      console.error('[mcc:router] render failed', err);
      view.innerHTML = `<div class="mcc-boot"><h1>页面加载失败</h1><p class="mcc-muted">${err.message || ''}</p></div>`;
    }
    currentPath = path;
  }

  function navigate(path, { replace } = {}) {
    const target = `#${path}`;
    if (replace) history.replaceState(null, '', target);
    else location.hash = target;
    if (replace) render();
  }

  window.addEventListener('hashchange', render);
  render();

  return {
    navigate,
    render,
    get path() {
      return currentPath;
    },
  };
}

export function goBack(fallbackPath = '/') {
  if (history.length > 1) history.back();
  else location.hash = `#${fallbackPath}`;
}
