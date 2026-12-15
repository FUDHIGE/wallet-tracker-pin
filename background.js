// 只负责弹系统通知（MAIN world 和 content script 都不能直接调 chrome.notifications）
chrome.runtime.onMessage.addListener((m) => {
  if (!m || m.type !== 'notify') return;
  chrome.notifications.create('', {
    type: 'basic',
    iconUrl: 'icon128.png',
    title: m.title.slice(0, 80),
    message: m.body.slice(0, 200),
    priority: 2
  });
});
