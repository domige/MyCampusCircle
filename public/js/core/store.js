// MyCampusCircle · 极简全局状态（A5 维护）
// 只放跨页面共享的少量状态：me / unread / meta。

const state = {
  me: null,
  unread: 0,
  meta: null,
  booted: false,
};

const listeners = new Set();

export const store = {
  get(key) {
    return key ? state[key] : state;
  },
  set(patch) {
    Object.assign(state, patch || {});
    listeners.forEach((fn) => {
      try {
        fn(state);
      } catch (err) {
        console.warn('[mcc:store] listener failed', err);
      }
    });
  },
  subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
};

if (typeof window !== 'undefined') {
  window.MCC = window.MCC || {};
  window.MCC.store = store;
}
