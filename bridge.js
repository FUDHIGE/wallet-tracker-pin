// 桥：普通 content script。MAIN world 读不到 chrome.storage，这里把设置写进 <html data-gmgn-pin>，
// 并把 MAIN 脚本发来的「系统通知」请求转给后台；弹窗 / 侧边栏来问状态时，读 <html data-gmgn-pin-status> 回给它。
// GP（设置结构和迁移）来自同一环境里先加载的 config.js。
const push = (s) => { document.documentElement.dataset.gmgnPin = JSON.stringify(s); };
GP.load(push);
chrome.storage.onChanged.addListener((_c, area) => { if (area === 'local') GP.load(push); });

window.addEventListener('message', (e) => {
  if (e.source !== window || !e.data || e.data.src !== 'gmgn-pin' || e.data.type !== 'notify') return;
  chrome.runtime.sendMessage({ type: 'notify', title: String(e.data.title || ''), body: String(e.data.body || '') }).catch(() => {});
});

chrome.runtime.onMessage.addListener((m, _s, reply) => {
  if (m && m.type === 'status') {
    try { reply(JSON.parse(document.documentElement.dataset.gmgnPinStatus || '{}')); } catch { reply({}); }
  }
});
