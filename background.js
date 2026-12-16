// 只负责弹系统通知（MAIN world 和 content script 都不能直接调 chrome.notifications）
let lastNotifyAt = 0;
chrome.runtime.onMessage.addListener((m, sender) => {
  if (!m || m.type !== 'notify' || sender.id !== chrome.runtime.id || !sender.tab) return;
  const now = Date.now();
  if (now - lastNotifyAt < 500) return;
  lastNotifyAt = now;
  chrome.notifications.create('', {
    type: 'basic',
    iconUrl: 'icon128.png',
    title: String(m.title || '').slice(0, 80),
    message: String(m.body || '').slice(0, 200),
    priority: 2
  });
});
