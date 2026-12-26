// MyCampusCircle · 图标集（A5 扩充为完整 24 个）
// 使用：icon('heart', 20, { fill: true })，返回内联 SVG 字符串。
// 统一规范：24 视框、1.6 描边、round 端点、currentColor。

const PATHS = {
  home: '<path d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1z"/>',
  compass: '<circle cx="12" cy="12" r="8.5"/><path d="m15.4 8.6-2.1 5-5 2.1 2.1-5z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  chat: '<path d="M20 12a7.5 7.5 0 0 1-11 6.6L4 20l1.4-4.6A7.5 7.5 0 1 1 20 12Z"/>',
  user: '<circle cx="12" cy="8" r="3.6"/><path d="M5 20c.8-3.4 3.6-5 7-5s6.2 1.6 7 5"/>',
  search: '<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>',
  bell: '<path d="M18 15V10a6 6 0 1 0-12 0v5l-1.5 2.5h15z"/><path d="M10 20a2 2 0 0 0 4 0"/>',
  heart: '<path d="M12 20s-7.5-4.4-7.5-9A4.5 4.5 0 0 1 12 7.7 4.5 4.5 0 0 1 19.5 11c0 4.6-7.5 9-7.5 9z"/>',
  star: '<path d="m12 4 2.3 5 5.2.5-4 3.6 1.2 5.2L12 15.6 7.3 18.3l1.2-5.2-4-3.6 5.2-.5z"/>',
  back: '<path d="m14.5 5-7 7 7 7"/>',
  more: '<circle cx="5" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
  send: '<path d="M4 11.5 20 4l-4.5 16-4-6.5z"/><path d="m11.5 13.5 4-4"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  check: '<path d="m5 12.5 4.5 4.5L19 7"/>',
  clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
  pin: '<path d="M12 21s6-5.6 6-10a6 6 0 1 0-12 0c0 4.4 6 10 6 10z"/><circle cx="12" cy="11" r="2.2"/>',
  shield: '<path d="M12 3.5 19 6v5.5c0 4.4-3 7.5-7 9-4-1.5-7-4.6-7-9V6z"/><path d="m9 11.5 2 2 4-4"/>',
  gift: '<path d="M4 9h16v11H4zM2.5 9V6h19v3M12 6v14"/><path d="M12 6C10 6 8 5.2 8 3.8 8 2.6 9 2 10 2.4c1.4.6 2 3.6 2 3.6Zm0 0c2 0 4-.8 4-2.2 0-1.2-1-1.8-2-1.4C12.6 3 12 6 12 6Z"/>',
  filter: '<path d="M4 6h16M7 12h10M10 18h4"/>',
  arrow: '<path d="M9 5l7 7-7 7"/>',
  camera: '<rect x="3" y="7" width="18" height="13" rx="2.5"/><circle cx="12" cy="13.5" r="3.4"/><path d="M8.5 7 10 4.5h4L15.5 7"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.6"/><path d="m4 18 5-5 4 4 3-3 4 4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.5v.1h-4v-.1a1.7 1.7 0 0 0-1-1.5 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.5-1H3v-4h.1a1.7 1.7 0 0 0 1.5-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.5V3h4v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.5 1h.1v4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  logout: '<path d="M14 4H6a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h8"/><path d="M16 8l4 4-4 4M20 12H10"/>',
  swap: '<path d="M4 8h13l-3-3M20 16H7l3 3"/>',
  leaf: '<path d="M20 4C10 4 5 8 5 14a6 6 0 0 0 6 6c6 0 9-6 9-16z"/><path d="M4 21c2-6 6-8 10-9"/>',
  bag: '<path d="M5.5 8h13l-1 12.5h-11z"/><path d="M9 8V6.5a3 3 0 0 1 6 0V8"/><path d="M9.5 12.5h5"/>',
  grid: '<rect x="4" y="4" width="7" height="7" rx="1.6"/><rect x="13" y="4" width="7" height="7" rx="1.6"/><rect x="4" y="13" width="7" height="7" rx="1.6"/><rect x="13" y="13" width="7" height="7" rx="1.6"/>',
  sparkles: '<path d="M12 4l1.7 4.6L18.3 10l-4.6 1.4L12 16l-1.7-4.6L5.7 10l4.6-1.4z"/><path d="M18.5 15l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7z"/>',
  flag: '<path d="M6 21V4"/><path d="M6 4.5h11.5l-2.4 3.8L17.5 12H6"/>',
  edit: '<path d="M4 20h4.2L19.5 8.7a2.1 2.1 0 0 0-3-3L5.2 17z"/><path d="m13.8 6.4 3 3"/>',
  checkCircle: '<circle cx="12" cy="12" r="8.5"/><path d="m8.4 12.3 2.4 2.4 4.8-5.2"/>',
  info: '<circle cx="12" cy="12" r="8.5"/><path d="M12 11v5M12 7.6v.3"/>',
  lock: '<rect x="5" y="10.5" width="14" height="9.5" rx="2.2"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><path d="M12 14.6v2"/>',
  mail: '<rect x="3.5" y="5.5" width="17" height="13" rx="2.4"/><path d="m4.2 7.8 7.8 5.8 7.8-5.8"/>',
  fileText: '<path d="M14 3.5H7a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8.5z"/><path d="M14 3.5v5h5M9 13h6M9 16.5h6"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14-5.3L4 8m0-5v5h5"/><path d="M4 13a8 8 0 0 0 14 5.3L20 16m0 5v-5h-5"/>',
  book: '<path d="M12 6.6C10.4 5.2 8 4.7 4 5.2v12.8c4-.5 6.4 0 8 1.4 1.6-1.4 4-1.9 8-1.4V5.2c-4-.5-6.4 0-8 1.4z"/><path d="M12 6.6v12.8"/>',
  users: '<circle cx="9" cy="8.5" r="3.2"/><path d="M3.6 19c.6-2.8 2.8-4.3 5.4-4.3s4.8 1.5 5.4 4.3"/><path d="M15.4 5.6a3.2 3.2 0 0 1 0 5.8M17.2 14.9c1.7.6 2.8 2 3.2 4.1"/>',
  eye: '<path d="M2.5 12S6 5.6 12 5.6 21.5 12 21.5 12 18 18.4 12 18.4 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/>',
  alert: '<path d="M12 3.5 21.2 19.5H2.8z"/><path d="M12 9.8v4.4M12 17.2v.2"/>',
  cameraPlus: '<rect x="3" y="7.5" width="18" height="12.5" rx="2.5"/><circle cx="12" cy="13.7" r="3.2"/><path d="M8.5 7.5 10 5h4l1.5 2.5"/>',
  heartFill: '<path d="M12 20s-7.5-4.4-7.5-9A4.5 4.5 0 0 1 12 7.7 4.5 4.5 0 0 1 19.5 11c0 4.6-7.5 9-7.5 9z"/>',
  pinFill: '<path d="M12 21s6-5.6 6-10a6 6 0 1 0-12 0c0 4.4 6 10 6 10z"/>',
};

export function icon(name, size = 20, opts = {}) {
  const path = PATHS[name] || PATHS.arrow;
  const stroke = opts.fill ? 'none' : 'currentColor';
  const fill = opts.fill ? 'currentColor' : 'none';
  return `<svg class="mcc-icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="${fill}" stroke="${stroke}" stroke-width="${opts.strokeWidth || 1.6}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${path}</svg>`;
}

export const iconNames = Object.keys(PATHS);
