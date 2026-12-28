// MAIN：仅接收同源代币路径，不读取插件设置、名单或成交记录。
(() => {
  if (window !== window.top) return;
  const requestEvent = 'wtp:token-navigation';
  const resultEvent = requestEvent + ':result';
  let pending = null, running = false;
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  function reply(job, ok, reason = '') {
    window.dispatchEvent(new CustomEvent(resultEvent, {
      detail: JSON.stringify({id: job.id, ok, reason})
    }));
  }
  function tokenPath(raw) {
    if (typeof raw !== 'string' || raw.length > 300) return '';
    try {
      const u = new URL(raw, location.origin);
      if (location.origin !== 'https://gmgn.ai' || u.origin !== location.origin ||
          u.username || u.password || u.search || u.hash) return '';
      const m = /^\/([a-z][a-z0-9_-]{1,17})\/token\/([a-zA-Z0-9]+)$/.exec(u.pathname);
      if (!m || /^(evm|all|multi|unknown|none|auto)$/.test(m[1])) return '';
      const tron = /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(m[2]);
      const valid = m[1] === 'tron' ? tron :
        m[1] === 'sol' ? !tron && /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(m[2]) : /^0x[\da-f]{40}$/i.test(m[2]);
      return valid ? u.pathname : '';
    } catch { return ''; }
  }
  function usable(r) {
    return r && typeof r.push === 'function' && typeof r.replace === 'function' &&
      typeof r.pathname === 'string' && typeof r.asPath === 'string' && r.isReady === true;
  }
  function router() {
    if (usable(window.next?.router)) return window.next.router;
    // 全局别名不可用时，读取当前已挂载的 Next RouterContext，不调用成交行。
    const el = document.getElementById('__next') || document.getElementById('root');
    const key = el && Object.keys(el).find(k => k.startsWith('__reactContainer'));
    const fiber = key && el[key];
    const todo = fiber ? [fiber.stateNode?.current || fiber] : [], seen = new Set();
    while (todo.length && seen.size < 6000) {
      const f = todo.pop();
      if (!f || seen.has(f)) continue;
      seen.add(f);
      const value = f.memoizedProps?.value;
      if (usable(value)) return value;
      if (f.sibling) todo.push(f.sibling);
      if (f.child) todo.push(f.child);
    }
    return null;
  }
  async function drain() {
    if (running) return;
    running = true;
    try {
      while (pending) {
        const job = pending;
        let success = false;
        // 初始化/路由切换尚未就绪时自动等待；快速连点只保留最后的目标。
        while (pending === job && Date.now() < job.until) {
          if (location.pathname === job.path) { success = true; break; }
          const r = router();
          if (r) {
            let hardNavigation = false;
            let blocked, timer;
            const hardBlocked = new Promise(resolve => { blocked = resolve; });
            const guard = e => {
              if (!e.destination?.sameDocument && e.cancelable && tokenPath(e.destination?.url) === job.path) {
                e.preventDefault();
                hardNavigation = true;
                blocked(false);
              }
            };
            // Next 自身在资源异常时也可能降级硬跳转，测试标签页已确认支持 Navigation API。
            window.navigation?.addEventListener('navigate', guard);
            try {
              await Promise.race([
                r.push(job.path, undefined, {scroll: false}),
                hardBlocked,
                new Promise(resolve => { timer = setTimeout(resolve, Math.max(0, job.until - Date.now())); })
              ]);
              success = !hardNavigation && location.pathname === job.path;
            } catch { /* 路由取消或初始化冲突，等待后重新取得当前路由。 */ }
            finally {
              clearTimeout(timer);
              window.navigation?.removeEventListener('navigate', guard);
            }
            if (success) break;
          }
          await sleep(250);
        }
        if (pending !== job) continue;
        pending = null;
        reply(job, success, success ? '' : 'unavailable');
      }
    } finally { running = false; }
  }
  document.addEventListener(requestEvent, e => {
    if (e.target !== document || typeof e.detail !== 'string' || e.detail.length > 600) return;
    let value;
    try { value = JSON.parse(e.detail); } catch { return; }
    if (typeof value?.id !== 'string' || !/^[\w-]{1,80}$/.test(value.id)) return;
    const path = tokenPath(value.url);
    if (!path) { reply(value, false, 'invalid'); return; }
    if (pending) reply(pending, false, 'superseded');
    pending = {id: value.id, path, until: Date.now() + 6000};
    Promise.resolve().then(drain);
  }, true);
})();
