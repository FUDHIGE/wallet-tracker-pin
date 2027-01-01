// MAIN：只调用 GMGN 已挂载的站内路由，不读名单、设置或成交记录。
(() => {
  if (window !== window.top || location.origin !== 'https://gmgn.ai') return;
  const requestEvent = 'wtp:token-navigation';
  const resultEvent = requestEvent + ':result';
  const installed = Symbol.for(requestEvent + ':spa-v2');
  if (window[installed]) return;
  let pending = null, nextBusy = null;
  function reply(job, ok, reason = '') {
    window.dispatchEvent(new CustomEvent(resultEvent, {
      detail: JSON.stringify({id: job.id, ok, reason})
    }));
  }
  function tokenPath(raw) {
    if (typeof raw !== 'string' || raw.length > 300) return '';
    try {
      const u = new URL(raw, location.origin);
      if (u.origin !== location.origin || (raw !== u.pathname && raw !== u.origin + u.pathname)) return '';
      const m = /^\/([a-z][a-z0-9_-]{1,17})\/token\/([a-zA-Z0-9]+)$/.exec(u.pathname);
      if (!m || /^(evm|all|multi|unknown|none|undefined|null|false|true|auto)$/.test(m[1])) return '';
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
  function nextRoute(r) {
    return {serial: true, run: path => r.push(path, undefined, {scroll: false})};
  }
  function router() {
    if (usable(window.next?.router)) return nextRoute(window.next.router);
    // GMGN 新版用 React Router 的 DataRouterContext。当前树随渲染切换，
    // 每次从根节点重新取，绝不直接写 history 或模拟点击成交行。
    for (const id of ['root','__next']) {
      const el = document.getElementById(id);
      const key = el && Object.keys(el).find(k => k.startsWith('__reactContainer'));
      const fiber = key && el[key];
      const todo = fiber ? [fiber.stateNode?.current || fiber] : [], seen = new Set();
      while (todo.length && seen.size < 6000) {
        const f = todo.pop();
        if (!f || seen.has(f)) continue;
        seen.add(f);
        const value = f.memoizedProps?.value;
        const r = value?.router;
        if (typeof r?.navigate === 'function' && typeof r.subscribe === 'function' &&
            typeof value.navigator?.push === 'function' && value.static !== true && r.state?.initialized !== false) {
          return {run: (path, replace) => r.navigate(path, {replace, preventScrollReset: true})};
        }
        if (usable(value)) return nextRoute(value);
        if (f.sibling) todo.push(f.sibling);
        if (f.child) todo.push(f.child);
      }
    }
    return null;
  }
  async function switchToken(job) {
    const nav = window.navigation;
    // 最低支持的 Chrome 提供 Navigation API。无整页跳转保护时保留原页。
    if (!nav?.addEventListener || !nav?.removeEventListener) return false;
    // 旧 Next 的 push 未必可取消，要等当前调用完成后再比较最新目标。
    // React Router 则直接提交新目标，由它取消上一次未完成的加载。
    if (nextBusy) await Promise.race([nextBusy, job.cancelled]);
    let retriedBlocked = false, attempts = 0;
    while (job === pending && Date.now() < job.until) {
      if (!job.interrupt && location.pathname === job.path) return true;
      let go;
      try { go = router(); } catch {}
      if (go) {
        let timer, stop, release, blocked = false;
        const stopped = new Promise(resolve => { stop = resolve; });
        const guard = e => {
          if (e.destination?.sameDocument || !e.cancelable) return;
          let to;
          try { to = new URL(e.destination.url, location.origin); } catch { return; }
          if (to.origin !== location.origin || (to.pathname !== job.path && e.navigationType !== 'reload')) return;
          e.preventDefault();
          blocked = true;
          stop();
        };
        nav.addEventListener('navigate', guard, {capture: true});
        if (go.serial) nextBusy = new Promise(resolve => { release = resolve; });
        else job.inFlight = true;
        try {
          timer = setTimeout(stop, Math.max(0, job.until - Date.now()));
          // 第二次点击又回到原币时，也要让路由器取消正在加载的中间目标。
          const replace = job.interrupt && location.pathname === job.path;
          job.interrupt = false;
          const call = go.run(job.path, replace);
          await Promise.race(go.serial ? [call, stopped] : [call, stopped, job.cancelled]);
        } catch { /* 初始化冲突时重新读取站内路由。 */ }
        finally {
          job.inFlight = false;
          if (release) { nextBusy = null; release(); }
          clearTimeout(timer);
          nav.removeEventListener('navigate', guard, {capture: true});
        }
        if (pending !== job) return false;
        if (blocked) {
          // 仅旧 Next 的资源初始化冲突可再试一次，重试仍须经过同一保护。
          if (!go.serial || retriedBlocked) return false;
          retriedBlocked = true;
        } else if (location.pathname === job.path) return true;
        if (++attempts >= 3) return false;
      }
      await Promise.race([new Promise(resolve => setTimeout(resolve, 200)), job.cancelled]);
    }
    return false;
  }
  document.addEventListener(requestEvent, e => {
    if (e.target !== document || typeof e.detail !== 'string' || e.detail.length > 600) return;
    let value;
    try { value = JSON.parse(e.detail); } catch { return; }
    if (typeof value?.id !== 'string' || !/^[\w-]{1,80}$/.test(value.id)) return;
    const path = tokenPath(value.url);
    if (!path) { reply(value, false, 'invalid'); return; }
    const prev = pending;
    const job = pending = {id: value.id, path, until: Date.now() + 6000, interrupt: !!(prev?.inFlight || prev?.interrupt)};
    job.cancelled = new Promise(resolve => { job.cancel = resolve; });
    if (prev) { prev.cancel(); reply(prev, false, 'superseded'); }
    const finish = ok => {
      if (pending !== job) return;
      pending = null;
      reply(job, ok, ok ? '' : 'unavailable');
    };
    Promise.resolve().then(() => switchToken(job)).then(finish, () => finish(false));
  }, true);
  window[installed] = true;
})();
