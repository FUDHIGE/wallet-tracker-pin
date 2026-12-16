// 桥：普通 content script。MAIN world 读不到 chrome.storage，这里把设置写进 <html data-gmgn-pin>，
// 并把 MAIN 脚本发来的「系统通知」请求转给后台；弹窗 / 侧边栏来问状态时，读 <html data-gmgn-pin-status> 回给它。
// GP（设置结构和迁移）来自同一环境里先加载的 config.js。
const NOTIFY_WINDOW_MS = 10000;
const NOTIFY_MAX_BURST = 5;
let allowNotify = false;
let notifyTimes = [];
const push = (s) => {
  allowNotify = s.enabled !== false && Array.isArray(s.rules) && s.rules.some((r) => r && r.on && r.notify);
  document.documentElement.dataset.gmgnPin = JSON.stringify(s);
};
GP.load(push);
chrome.storage.onChanged.addListener((_c, area) => { if (area === 'local') GP.load(push); });

window.addEventListener('message', (e) => {
  if (e.source !== window || e.origin !== location.origin || !e.data || e.data.src !== 'gmgn-pin' || e.data.type !== 'notify') return;
  if (!allowNotify || !document.hidden) return;
  const now = Date.now();
  notifyTimes = notifyTimes.filter((t) => now - t < NOTIFY_WINDOW_MS);
  if (notifyTimes.length >= NOTIFY_MAX_BURST) return;
  notifyTimes.push(now);
  chrome.runtime.sendMessage({ type: 'notify', title: String(e.data.title || '').slice(0, 80), body: String(e.data.body || '').slice(0, 200) }).catch(() => {});
});

chrome.runtime.onMessage.addListener((m, sender, reply) => {
  if (sender.id !== chrome.runtime.id) return;
  if (m && m.type === 'status') {
    const raw = document.documentElement.dataset.gmgnPinStatus || '{}';
    if (raw.length > 262144) { reply({}); return; }
    try { reply(JSON.parse(raw)); } catch { reply({}); }
  }
});
