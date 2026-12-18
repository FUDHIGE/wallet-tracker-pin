// 和 pin.js 同处 ISOLATED。网页不能通过 postMessage 请求系统通知。
const TrackerBridge = (() => {
  // 在 document_start 注册。仅接收当前请求的同步结果，避免把数据留在 DOM。
  // 页面与 MAIN 脚本共享环境，响应仍视作不可信输入，必须由 pin.js 校验。
  function pageReader(event, maxLength) {
    let reading = false, raw;
    window.addEventListener(event + ':result', (e) => {
      e.stopImmediatePropagation();
      if (reading && typeof e.detail === 'string' && e.detail.length <= maxLength) raw = e.detail;
    }, true);
    return (target = document) => {
      if (reading) return null;
      reading = true;
      try {
        target.dispatchEvent(new Event(event, { bubbles: true }));
        return raw ? JSON.parse(raw) : null;
      } catch { return null; }
      finally { reading = false; raw = undefined; }
    };
  }
  const readTrackingChains = typeof SolBackup!=='undefined'&&SolBackup.windows ? pageReader('wtp:tracking-chains',2048) : null;
  const readGroups = pageReader('wtp:groups', 8 * 1024 * 1024);
  const readHistory = pageReader('wtp:history', 5 * 1024 * 1024);
  const readTrade = pageReader('wtp:trade', 4096);

  function connect(apply, status, capture) {
    const windows=typeof SolBackup!=='undefined' && SolBackup.windows;
    const keys=['enabled','volume','theme','rules','resonance','resonanceOptions'];
    if(windows)keys.push('solBackup');
    let version = 0;
    function refresh() {
      const current = ++version;
      GP.load(settings => {
        if (current === version) apply(settings);
      });
    }
    refresh();
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && keys.some(k => Object.hasOwn(changes, k))) refresh();
    });
    chrome.runtime.onMessage.addListener((m, sender, reply) => {
      if (sender.id !== chrome.runtime.id) return;
      if(windows && m?.type==='sol-backup-preview' && capture){
        if(chrome.extension?.inIncognitoContext || window!==window.top) return;
        try { reply({ok:true,value:capture()}); }
        catch (e) { reply({ok:false,error:String(e?.message||'无法读取 SOL 名单').slice(0,120)}); }
        return;
      }
      if(m?.type!=='status')return;
      const value = status(m.reread===true);
      if (JSON.stringify(value).length > 262144) {
        reply({ ...value, lost: {}, diag: {}, info: '重叠明细过多，已省略' });
      } else reply(value);
    });
  }
  function notify(ruleId, label, count, body) {
    if (!document.hidden || !chrome.runtime.id) return;
    chrome.runtime.sendMessage({
      type: 'notify', ruleId, count, title: label.slice(0, 64), body: body.slice(0, 200)
    }).catch(() => {});
  }
  // 只经扩展自身消息通道传递，不写入页面或持久化设置。
  async function solSession(message) {
    try {
      if (typeof chrome !== 'undefined' && chrome.runtime?.id) return await chrome.runtime.sendMessage(message);
    } catch {}
    return null;
  }
  return { connect, notify, readGroups, readTrade, solSession, readHistory, readTrackingChains };
})();
