// 在 GMGN 追踪页按 F12 → Console 粘贴运行。
// 找出页面里所有包含 SUFFIX 结尾地址的数据，打印它所在的位置和字段，用来查 GMGN 把备注存在哪。
// 只在本地打印，不发送任何东西。
(async () => {
  const SUFFIX = 'k7n7';             // 地址结尾，换成你想查的钱包
  const SENSITIVE_KEY = /token|auth|session|secret|cookie|jwt|key|sign|pass|cred/i;
  const redact = (s) => String(s).replace(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/g, '[REDACTED_JWT]');
  const out = [];
  const hit = (s) => typeof s === 'string' && s.length >= 32 && s.length <= 44 && s.endsWith(SUFFIX);
  const brief = (o) => {
    try {
      return redact(JSON.stringify(o, (k, v) => {
        if (k && SENSITIVE_KEY.test(k)) return '[REDACTED]';
        if (typeof v === 'string') { const s = redact(v); return s.length > 60 ? s.slice(0, 60) + '…' : s; }
        return v;
      })).slice(0, 400);
    } catch { return redact(String(o)).slice(0, 200); }
  };
  // 1) React 状态
  const el = document.querySelector('#__next') || document.body;
  const fk = Object.keys(el).find((k) => k.startsWith('__reactContainer') || k.startsWith('__reactFiber'));
  let root = fk && el[fk]; if (root && root.stateNode && root.stateNode.current) root = root.stateNode.current;
  const seen = new WeakSet();
  const visit = (v, path, d) => {
    if (!v || typeof v !== 'object' || d > 6 || seen.has(v) || out.length > 40) return;
    if (v.$$typeof || v.nodeType || v.stateNode !== undefined) return;
    seen.add(v);
    for (const k in v) {
      let x; try { x = v[k]; } catch { continue; }
      if (hit(k)) out.push({ where: 'react', path: path + '[KEY ' + k + ']', value: brief(x) });
      else if (hit(x)) out.push({ where: 'react', path: path + '.' + k, obj: brief(v) });
      else if (x && typeof x === 'object') visit(x, path + '.' + k, d + 1);
    }
  };
  const stack = root ? [root] : []; let n = 0;
  while (stack.length && n++ < 60000) {
    const f = stack.pop();
    let h = f.memoizedState, i = 0;
    while (h && typeof h === 'object' && i++ < 60) { visit(h.memoizedState, (f.type && (f.type.displayName || f.type.name)) || 'fiber', 0); h = h.next; }
    if (f.memoizedProps) visit(f.memoizedProps, 'props', 3);
    if (f.sibling) stack.push(f.sibling); if (f.child) stack.push(f.child);
  }
  // 2) localStorage / sessionStorage（跳过可能含登录凭证的 key，并脱敏 JWT）
  for (const [name, st] of [['localStorage', localStorage], ['sessionStorage', sessionStorage]]) {
    for (let i = 0; i < st.length; i++) {
      const k = st.key(i), v = st.getItem(k) || '';
      if (SENSITIVE_KEY.test(k)) continue;
      const j = v.indexOf(SUFFIX);
      if (j >= 0) out.push({ where: name, key: k, around: redact(v.slice(Math.max(0, j - 120), j + 120)) });
    }
  }
  // 3) IndexedDB 库名
  const dbs = indexedDB.databases ? (await indexedDB.databases()).map((d) => d.name) : [];
  // 4) 页面上显示这个地址的行文字
  const rowsTxt = [...document.querySelectorAll('a[href*="' + SUFFIX + '"]')].slice(0, 5).map((a) => (a.closest('a[data-sentry-component], [data-testid]') || a).innerText.replace(/\s+/g, ' ').slice(0, 160));
  const res = { found: out.length, out, indexedDB: dbs, rows: rowsTxt, url: location.pathname };
  console.log(JSON.stringify(res, null, 1));
  console.log('⚠️ 请先检查输出不含敏感信息后再手动复制分享');
})();
