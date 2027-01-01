// 开发排查：只显示固定字段名和计数，不输出原值、地址、路径、存储键名或页面文字。
(() => {
  const SUFFIX = ''; // 设置为要核对的公开地址末尾 4–12 个字符后再运行。
  if (!/^[a-zA-Z0-9]{4,12}$/.test(SUFFIX)) return;
  const fields = ['mark','remark','name','following_name','wallet_remark','maker_remark','nick_name','emoji','color'];
  const address = v => typeof v === 'string' && v.endsWith(SUFFIX) &&
    /^(0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(v);
  const matches = [];
  const seen = new WeakSet();
  let remaining = 60000;
  function visit(obj, source, depth) {
    if (!obj || typeof obj !== 'object' || depth > 6 || seen.has(obj) ||
        remaining <= 0 || matches.length >= 40) return;
    if (obj.$$typeof || obj.nodeType || obj.stateNode !== undefined) return;
    seen.add(obj);
    for (const k of Object.keys(obj)) {
      if (--remaining < 0 || matches.length >= 40) break;
      if (/auth|token|session|secret|cookie|jwt|private|password|mnemonic|seed|credential/i.test(k)) continue;
      let v;
      try { v = Object.getOwnPropertyDescriptor(obj, k)?.value; } catch { continue; }
      const isKey = address(k);
      if (isKey || address(v)) {
        const item = isKey ? v : obj;
        matches.push({ source, depth, isKey, fields: fields.filter(f => item && Object.hasOwn(item, f)) });
      } else if (typeof v === 'object') visit(v, source, depth + 1);
    }
  }
  const root = document.querySelector('#__next') || document.body;
  const key = Object.keys(root).find(k => k.startsWith('__reactContainer') || k.startsWith('__reactFiber'));
  const fiber = key && root[key];
  const stack = fiber ? [fiber.stateNode?.current || fiber] : [];
  for (let i = 0; stack.length && i < 40000 && remaining > 0 && matches.length < 40; i++) {
    const f = stack.pop();
    let h = f.memoizedState;
    for (let j = 0; h && j < 60; j++, h = h.next) visit(h.memoizedState, 'hook', 0);
    visit(f.memoizedProps, 'props', 0);
    if (f.sibling) stack.push(f.sibling);
    if (f.child) stack.push(f.child);
  }
  const result = { matches, truncated: remaining <= 0 || matches.length >= 40 };
  for (const name of ['localStorage','sessionStorage']) {
    try {
      const st = window[name];
      let n = 0;
      for (let i = 0; i < st.length; i++) {
        const k = st.key(i);
        if (!k || /auth|token|session|secret|cookie|jwt|key|sign|pass|cred|mnemonic|seed/i.test(k)) continue;
        if (st.getItem(k)?.includes(SUFFIX)) n++;
      }
      result[name] = n;
    } catch { result[name] = null; }
  }
  console.log(JSON.stringify(result, null, 2));
})();
