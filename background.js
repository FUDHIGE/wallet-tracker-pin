// 只负责弹系统通知（MAIN world 和 content script 都不能直接调 chrome.notifications）
const NOTIFY_WINDOW_MS = 10000;
const NOTIFY_MAX_BURST = 10;
let notifyTimes = [];
chrome.runtime.onMessage.addListener((m, sender) => {
  if (!m || m.type !== 'notify' || sender.id !== chrome.runtime.id || !sender.tab) return;
  const now = Date.now();
  notifyTimes = notifyTimes.filter((t) => now - t < NOTIFY_WINDOW_MS);
  if (notifyTimes.length >= NOTIFY_MAX_BURST) return;
  notifyTimes.push(now);
  chrome.notifications.create('', {
    type: 'basic',
    iconUrl: 'icon128.png',
    title: String(m.title || '').slice(0, 80),
    message: String(m.body || '').slice(0, 200),
    priority: 2
  });
});
