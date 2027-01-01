// 滑动窗口按实际发出的系统通知计数，超额的成交仅保留每组计数和最近样例。
const WINDOW_MS = 10000, TAB_LIMIT = 5, GLOBAL_LIMIT = 10;
const pending = new Map(); // tabId -> Map(ruleId, { title, body, count })
let sent = [], timer;

function nextSlot(tab, now) {
  sent = sent.filter(item => item.time > now - WINDOW_MS);
  const local = sent.filter(item => item.tab === tab);
  return Math.max(now,
    sent.length >= GLOBAL_LIMIT ? sent[0].time + WINDOW_MS : now,
    local.length >= TAB_LIMIT ? local[0].time + WINDOW_MS : now);
}

function show(tab, title, message, now) {
  sent.push({ tab, time: now });
  chrome.notifications.create('', {
    type: 'basic', iconUrl: 'icon128.png', priority: 2,
    title: title.slice(0, 80), message: message.slice(0, 200)
  }).catch(() => console.warn('无法创建系统通知，请检查通知权限'));
}

function flush() {
  clearTimeout(timer);
  const now = Date.now();
  let next = Infinity;
  for (const [tab, groups] of pending) {
    const slot = nextSlot(tab, now);
    if (slot > now) { next = Math.min(next, slot); continue; }
    const items = [...groups.values()];
    const total = items.reduce((sum, g) => sum + g.count, 0);
    const lines = items.slice(0, 3).map(g => g.title.slice(0, 20) + ' ×' + g.count + ' · ' + g.body.split('\n')[0].slice(0, 26));
    if (items.length > 3) lines.push(globalThis.WtpLang?.en ? '+'+(items.length-3)+' more groups' : '另有 ' + (items.length - 3) + ' 个分组');
    show(tab, globalThis.WtpLang?.en ? 'Alert summary · '+items.length+' groups · '+total+' alerts' : '提醒汇总 · ' + items.length + ' 组 · ' + total + ' 条', lines.join('\n'), now);
    pending.delete(tab);
  }
  if (Number.isFinite(next)) timer = setTimeout(flush, Math.max(0, next - Date.now()));
}

// 只在扩展会话内保留一份已核对的 SOL 名单，普通窗口和无痕窗口分开。
// 分组 UUID 用来判断两页是否看到同一份 EVM 名单，不能用 "default" 或相同人数替代。
const sessionKeys = ['verifiedSol', 'verifiedSolPrivate'];
const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
async function solSession(m, sender) {
  if (!chrome.storage.session || !Array.isArray(m.scope) || !m.scope.length ||
      m.scope.length > 500 || !m.scope.every(id => typeof id === 'string' && uuid.test(id))) return null;
  const key = sessionKeys[sender.tab.incognito ? 1 : 0];
  const scope = m.scope.join(',');
  const session = chrome.storage.session;
  if (m.type === 'publishSol') {
    if (!/^https:\/\/gmgn\.ai\/follow(?:[?#]|$)/.test(sender.url)) return null;
    const {groups, records} = m;
    if (!Array.isArray(groups) || groups.length > 500 || !groups.length ||
        !Array.isArray(records) || records.length > 10000) return null;
    const allowed = new Set(groups.map(g => g.id));
    if (allowed.size !== groups.length || !groups.every(g => uuid.test(g.id) &&
        typeof g.name === 'string' && g.name.length <= 120 && Number.isSafeInteger(g.count) && g.count >= 0) ||
        !records.every(([a,ids]) => /^(?!T.{33}$)[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(a) &&
          Array.isArray(ids) && ids.length && ids.every(id => allowed.has(id)))) return null;
    await session.set({[key]: {scope, groups, records, verifiedAt: Date.now()}});
    return true;
  }
  const value = (await session.get(key))[key];
  if (!value || !Array.isArray(value.records) || value.records.some(r=>/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(r?.[0])) || value.scope !== scope || !Number.isSafeInteger(value.verifiedAt) ||
      value.verifiedAt <= 0 || value.verifiedAt > Date.now()) return null;
  return value;
}

chrome.runtime.onMessage.addListener((m, sender, reply) => {
  const tab = sender.tab?.id;
  if (sender.id !== chrome.runtime.id || !Number.isInteger(tab) || sender.frameId !== 0 ||
      sender.origin !== 'https://gmgn.ai') return;
  if(!['publishSol','readSol','notify'].includes(m?.type))return;
  if(globalThis.WtpAccess){
    WtpAccess.ok().then(ok=>{
      if(!ok)return reply(null)
      if(m.type!=='notify')return solSession(m,sender).then(reply,()=>reply(null))
      enqueueNotification(m,tab);reply(true)
    }).catch(()=>reply(null))
    return true
  }
  if (m?.type === 'publishSol' || m?.type === 'readSol') {
    solSession(m, sender).then(reply, () => reply(null));
    return true;
  }
  enqueueNotification(m,tab);
});
globalThis.WtpAccess?.on(ok=>{if(!ok){clearTimeout(timer);pending.clear()}});
function enqueueNotification(m,tab){
  if (m?.type !== 'notify' ||
      typeof m.ruleId !== 'string' || !m.ruleId || typeof m.title !== 'string' ||
      typeof m.body !== 'string' || !Number.isSafeInteger(m.count) || m.count < 1) return;
  const title = m.title.slice(0, 64), body = m.body.slice(0, 200);
  flush(); // 先处理排队的提醒
  const now = Date.now();
  if (nextSlot(tab, now) <= now) {
    show(tab, m.count > 1 ? title + ' · ' + m.count + (globalThis.WtpLang?.en?' alerts':' 条') : title, body, now);
    return;
  }
  if (!pending.has(tab)) pending.set(tab, new Map());
  const groups = pending.get(tab);
  const count = (groups.get(m.ruleId)?.count || 0) + m.count;
  groups.set(m.ruleId, { title, body, count });
  flush();
}

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== 'local') return;
  if (changes.enabled?.newValue === false) {
    pending.clear();
    chrome.storage.session?.remove(sessionKeys).catch(() => {});
  }
  if (changes.rules) {
    const enabled = new Set((changes.rules.newValue || []).filter(r => r.on && r.notify).map(r => r.id));
    for (const [tab, groups] of pending) {
      for (const id of groups.keys()) if (!enabled.has(id)) groups.delete(id);
      if (!groups.size) pending.delete(tab);
    }
  }
  flush();
});

// 共振成交记录使用独立的本地数据库，不读写 SOL 会话名单。
if(typeof importScripts==='function')importScripts('usage-worker.js');
if(typeof importScripts==='function')importScripts('history-db.js');
if(typeof importScripts==='function')importScripts('remark-session.js');
if(typeof importScripts==='function')importScripts('roster.js','roster-worker.js');

if(typeof importScripts==='function')importScripts('pve-shared.js','pve-vault.js','pve-api.js','settings-backup.js','pve-worker.js');
