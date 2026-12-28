// 弹窗 / 侧边栏：提醒组的设置界面。GP 来自 config.js，__gmgnSounds 来自 sounds.js。
const $ = (id) => document.getElementById(id);
const esc = (x) => String(x == null ? '' : x).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const version = chrome.runtime?.getManifest?.().version || '';
const SOUNDS = window.__gmgnSounds.list;

// ---------- 图标（24×24 线性图标） ----------
const P = {
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
  moon: '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>',
  auto: '<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18Z" fill="currentColor"/>',
  side: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M15 3v18"/>',
  vol: '<path d="M11 5 6 9H2v6h4l5 4Z"/><path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14"/>',
  mute: '<path d="M11 5 6 9H2v6h4l5 4Z"/><path d="m22 9-6 6M16 9l6 6"/>',
  pulse: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>',
  up: '<path d="m18 15-6-6-6 6"/>', down: '<path d="m6 9 6 6 6-6"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  layers: '<path d="m12 2 10 5-10 5L2 7Z"/><path d="m2 17 10 5 10-5M2 12l10 5 10-5"/>',
  drop: '<path d="M12 2.7s-6 6.3-6 10.8a6 6 0 0 0 12 0C18 9 12 2.7 12 2.7Z"/>',
  tag: '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4Z"/><circle cx="7.5" cy="7.5" r="1.5" fill="currentColor"/>',
  bolt: '<path d="M13 2 3 14h9l-1 8 10-12h-9z"/>',
  buy: '<path d="m22 7-8.5 8.5-5-5L2 17"/><path d="M16 7h6v6"/>',
  sell: '<path d="m22 17-8.5-8.5-5 5L2 7"/><path d="M16 17h6v-6"/>',
  both: '<path d="m21 16-4 4-4-4M17 20V4M3 8l4-4 4 4M7 4v16"/>',
  list: '<path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01"/>',
  tint: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M7 5v14" stroke-width="3.5"/>',
  dim: '<path d="M9.9 4.2A10 10 0 0 1 12 4c7 0 10 8 10 8a13 13 0 0 1-1.7 2.7M6.6 6.6A13 13 0 0 0 2 12s3 8 10 8a9.7 9.7 0 0 0 5.4-1.6M2 2l20 20M14.1 14.1a3 3 0 1 1-4.2-4.2"/>',
  ban: '<circle cx="12" cy="12" r="9"/><path d="m5.7 5.7 12.6 12.6"/>',
  msg: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  bar: '<rect x="3" y="3" width="18" height="18" rx="3"/><rect x="7" y="6" width="10" height="3.5" rx="1" fill="currentColor" stroke="none"/>',
  toast: '<rect x="3" y="3" width="18" height="18" rx="3"/><rect x="11.5" y="6" width="6.5" height="5" rx="1" fill="currentColor" stroke="none"/>',
  silent: '<path d="M8.7 3A6 6 0 0 1 18 8a21 21 0 0 0 .6 5M17 17H3s3-2 3-9a4.7 4.7 0 0 1 .3-1.7M10.3 21a1.9 1.9 0 0 0 3.4 0M2 2l20 20"/>',
  pin: '<path d="M12 17v5M9 10.8V4h6v6.8l2.6 3.2H6.4z"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  dollar: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',
  music: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  play: '<path d="M6 3.5v17L20 12z"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.9 1.9 0 0 0 3.4 0"/>',
  users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'
};
const ic = (n) => `<svg viewBox="0 0 24 24">${P[n]}</svg>`;

const CHAIN = { sol: ['SOL', '#9945ff'], evm: ['EVM', '#f0b90b'], tron: ['TRON', '#f3484e'], multi: ['MULTI', '#b8c0cc'] };
const hasChain = (c) => typeof c === 'string' && Object.hasOwn(CHAIN, c);
const chainName = (c) => (hasChain(c) ? CHAIN[c][0] : String(c || '').toUpperCase());
const safeColor = (c, fb = '#ff7a00') => (typeof c === 'string' && /^#[0-9a-f]{6}$/i.test(c) ? c : fb);
const safeInt = (v) => (Number.isFinite(Number(v)) ? Math.max(0, Math.trunc(Number(v))) : 0);
const safeNum = (v, min, max, fb) => { if (v === '' || v == null) return fb; const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fb; };
const GENERIC = ['multi', ''];
let curChains = [];              // GMGN 上当前选中的链（可能多条）
const offChain = (c) => curChains.length && !GENERIC.includes(c || '') && !curChains.includes(c);
const chainBadge = (c, status = false) => c ? `<span class="cb${offChain(c) ? ' dim' : ''}" style="--k:${hasChain(c) ? CHAIN[c][1] : '#888'}" title="${c === 'multi' ? '混合分组' : status ? (curChains.includes(c) ? '页面所选链' : '从钱包名单识别，未确认页面选中') : offChain(c) ? '页面未显示选中这类链' : esc(chainName(c))}">${esc(chainName(c))}</span>` : '';
let cache = [];                  // 最近一次读到的 GMGN 分组，离开 GMGN 页面时下拉框还能显示
chrome.storage.local.get('walletGroupList', (r) => { cache = cleanGroups(r.walletGroupList); if (S) render(); });
let S = null;                    // 当前设置
let pageGroups = [];             // 页面上读到的 GMGN 分组
let counts = {};                 // 每组真正按它提醒的钱包数
let lost = {};                   // 每组被上面的组占走的钱包 {ruleId: {winnerId: [名字]}}
const open = new Set();          // 展开的卡片

// ---------- 主题 ----------
const mq = matchMedia('(prefers-color-scheme: light)');
function applyTheme() {
  const mode=S?.theme||'auto',light=mode==='auto'?mq.matches:mode==='light';
  document.documentElement.dataset.theme=light?'light':'dark';
  const b=$('theme');
  b.innerHTML=ic(light?'sun':'moon');
  b.title=light?'猫宁 · 切换到夜间模式':'古耐 · 切换到白天模式';
  b.setAttribute('aria-label',b.title);
  if($('look'))$('look').value=mode;
}
function setLook(value){
  if(!S)return;
  S.theme=value;applyTheme();save(true,value==='auto'?'跟随系统':value==='light'?'猫宁':'古耐');
}
mq.addEventListener('change',applyTheme);
$('theme').onclick=()=>setLook(document.documentElement.dataset.theme==='light'?'dark':'light');

// LOGO：优先用 logo.png（tools/make-icons.py 生成），没有就用内置的 logo.svg
$('logoImg').addEventListener('error', () => { $('logoImg').src = 'logo.svg'; }, { once: true });

// ---------- 侧边栏 ----------
if(!chrome.extension.inIncognitoContext){
 document.body.classList.add('side','tide');
 if(!new URLSearchParams(location.search).has('side'))document.body.classList.add('mini');
}
$('side').innerHTML = ic('side') + '<span>侧边栏</span>';
$('monitorIcon').innerHTML = ic('pulse');
$('diagBtn').innerHTML = ic('pulse') + '<span>诊断</span>';
$('add').innerHTML = ic('plus') + '<span>添加提醒组</span>';
$('diagBtn').addEventListener('click', () => {
  const expanded=$('diag').classList.toggle('on');
  $('diagBtn').setAttribute('aria-expanded',String(expanded));
});
let winId = null;
chrome.windows.getCurrent((w) => { winId = w.id; });
$('side').addEventListener('click', () => {
  if (!chrome.sidePanel) { toast('这个 Chrome 版本不支持侧边栏（需要 116 以上）'); return; }
  chrome.sidePanel.open({ windowId: winId }).then(() => window.close()).catch((e) => toast('打开侧边栏失败：' + e.message));
});

// ---------- 保存 ----------
let saveT = 0, toastT = 0;
function toast(t, ok, duration=1400) {
  $('toast').innerHTML = (ok ? ic('check') : '') + esc(t); $('toast').classList.add('on');
  clearTimeout(toastT); toastT = setTimeout(() => $('toast').classList.remove('on'), duration);
}
function save(now, msg) {
  clearTimeout(saveT);
  saveT = setTimeout(() => { saveT=0;GP.save(S, () => toast(msg || '已保存', true)); }, now ? 0 : 350);
}
const rule = (id) => S.rules.find((r) => r.id === id);
const ruleTitle = (r) => (r.src === 'custom' ? (r.label || '自定义名单') : (r.gname || '未选分组'));

// ---------- 渲染 ----------
const seg = (key, val, opts) => `<span class="seg" data-k="${key}">${opts.map(([v, icon, t, tip]) => `<button data-v="${v}" title="${tip || t}" class="${String(val) === String(v) ? 'on' : ''}">${ic(icon)}<span>${t}</span></button>`).join('')}</span>`;
const tog = (key, on, title) => `<label class="tg" title="${title || ''}"><input type="checkbox" data-k="${key}" ${on ? 'checked' : ''}><i></i></label>`;
const field = (icon, label, body, tip) => `<div class="f"${tip ? ` title="${tip}"` : ''}>${ic(icon)}<span class="lb">${label}</span><span class="ctlr">${body}</span></div>`;

function sourceSelect(r) {
  const list = pageGroups.length ? pageGroups : cache;
  // 按组里钱包的链分开：当前选中的链排前面，多链组、EVM、空组放后面
  const rank = (c) => (curChains.includes(c) ? 0 : c === 'multi' ? 3 : c === '' ? 4 : 1);
  const keys = [...new Set(list.map((g) => g.chain || ''))].sort((x, y) => rank(x) - rank(y) || x.localeCompare(y));
  const label = (c) => c === 'multi' ? '混合分组' : c === '' ? '暂未读到成员' : `${chainName(c)} 分组`;
  const chosen = r.src === 'gmgn' && GP.resolveGroup(list, r);
  const groupsHtml = keys.map((c) => `<optgroup label="${esc(label(c))}">${list.filter((g) => (g.chain || '') === c).map((g) => {
    const sel = chosen === g;
    const amount = g.expected != null && g.expected !== g.count
      ? '已读 ' + safeInt(g.count) + ' / ' + safeInt(g.expected)
      : safeInt(g.count) + ' 个钱包';
    return `<option value="g:${esc(c)}:${esc(g.id)}:${esc(g.name)}" ${sel ? 'selected' : ''}>${esc(g.name)}（${amount}）</option>`;
  }).join('')}</optgroup>`).join('');
  const head = [];
  if (r.src === 'gmgn' && !r.gname) head.push('<option value="" selected disabled>选择 GMGN 分组…</option>');
  else if (r.src === 'gmgn' && !chosen) head.push(`<option value="g:${esc(r.chain)}:${esc(r.gid)}:${esc(r.gname)}" selected>${esc(r.gname)}（还没读到）</option>`);
  return `<select class="grow" data-k="source">${head.join('')}${groupsHtml || '<optgroup label="GMGN 分组"><option disabled>打开 GMGN 追踪页后显示</option></optgroup>'}<optgroup label="自己建"><option value="custom" ${r.src === 'custom' ? 'selected' : ''}>自定义名单</option></optgroup></select>`;
}

// 收起时显示的设置摘要
function summary(r) {
  const sides = { buy: '买入', sell: '卖出', both: '买卖' }[r.sides] || '';
  const pop = { bar: '顶部弹出', toast: '右上弹出', none: '不弹' }[r.popup] || '';
  const snd = r.sound === 'none' ? '静音' : (SOUNDS.find((x) => x.id === r.sound) || {}).name || '';
  return [sides, pop, r.pin ? `置顶 ${r.pinSec} 秒` : '', r.row === 'dim' ? '列表淡化' : '', snd, r.minUsd > 0 ? `≥ $${r.minUsd}` : '', r.notify ? '后台通知' : ''].filter(Boolean).join(' · ');
}
function overlapInfo(r) {
  const L = Object.hasOwn(lost, r.id) ? lost[r.id] : null;
  if (!L || typeof L !== 'object' || Array.isArray(L)) return null;
  const parts = [];
  let total = 0;
  for (const [wid, val] of Object.entries(L)) {
    let n = 0, rawNames = [];
    if (Array.isArray(val)) { n = val.length; rawNames = val; }
    else if (val && typeof val === 'object') { n = safeInt(val.n); rawNames = Array.isArray(val.names) ? val.names : []; }
    if (!n) continue;
    total += n;
    if (parts.length < 50) {
      const w = rule(wid);
      parts.push({ title: w ? ruleTitle(w) : '其他组', color: safeColor(w && w.color, '#888888'), n, names: rawNames.slice(0, 8).map((x) => String(x || '').slice(0, 80)) });
    }
  }
  if (!total) return null;
  return { n: total, parts };
}
function overlapChip(r) {
  const o = overlapInfo(r);
  if (!o) return '';
  const tip = o.parts.map((p) => `按「${p.title}」提醒：${p.names.slice(0, 8).join('、')}${p.n > 8 ? ` 等 ${p.n} 个` : ''}`).join('\n');
  return `<span class="chip ov" title="${esc(tip)}">${ic('users')}${o.n} 个重叠</span>`;
}
function overlapHint(r) {
  const o = overlapInfo(r);
  if (!o) return '';
  return `<div class="ovh">${ic('users')}<span>${o.parts.map((p) => `<b style="color:${safeColor(p.color, '#888888')}">${esc(p.names.slice(0, 3).join('、'))}${p.n > 3 ? ` 等 ${p.n} 个` : ''}</b> 也在「${esc(p.title)}」里，按「${esc(p.title)}」提醒`).join('；')}。想按这个组提醒，用 ▲ 把它移到上面。</span></div>`;
}

function card(r, i) {
  const n = Object.hasOwn(counts, r.id) ? safeInt(counts[r.id]) : null;
  const col = safeColor(r.color);
  return `<div class="card ${open.has(r.id) ? 'open' : ''} ${r.on ? '' : 'off'}" data-id="${esc(r.id)}" style="--c:${col}">
  <div class="hd" data-act="toggle">
    <span class="dot"></span>
    <div class="hm">
      <div class="h1">${r.src === 'gmgn' ? chainBadge(r.chain) : ''}<span class="nm" ${r.label||r.gid||(r.gname&&r.gname!=='高手')?'data-user-name':''}>${esc(ruleTitle(r))}</span>
      ${n == null ? '' : `<span class="chip" title="正在提醒的钱包数">${ic('users')}${n}</span>`}
      ${overlapChip(r)}</div>
      <div class="sum">${esc(summary(r))}</div>
    </div>
    <button class="ib" data-act="up" title="上移（靠上的组优先）" ${i === 0 ? 'disabled' : ''}>${ic('up')}</button>
    <button class="ib" data-act="down" title="下移" ${i === S.rules.length - 1 ? 'disabled' : ''}>${ic('down')}</button>
    <button class="ib" data-act="del" title="删除这个组">${ic('trash')}</button>
    ${tog('on', r.on, '启用这个组')}
    <span class="chev" title="${open.has(r.id)?'收起提醒组':'展开提醒组'}">${ic('down')}</span>
  </div>
  <div class="bd">
    ${overlapHint(r)}
    ${field('layers', '来源', sourceSelect(r))}
    ${r.src === 'custom' ? `
    ${field('tag', '名单名字', `<input type="text" class="grow" data-k="label" value="${esc(r.label)}" placeholder="比如：老鲸鱼">`)}
    <textarea data-k="list" placeholder="每行一个地址，后面可跟备注&#10;0xabc...123 老王&#10;7xKXtg...9Ab 鲸鱼A">${esc(r.list)}</textarea>
    <div class="hint">EVM / Solana / TRON 地址都行；同一钱包在多个组时，按靠上的组提醒。</div>` : ''}
    ${field('drop', '颜色', `<span class="sw">${GP.PALETTE.map(([c, nm]) => `<button data-act="color" data-v="${c}" title="${nm}" style="--s:${c}" class="${c === col ? 'on' : ''}"></button>`).join('')}</span>`)}
    ${field('bolt', '触发', seg('sides', r.sides, [['buy', 'buy', '买入'], ['sell', 'sell', '卖出'], ['both', 'both', '都提醒', '买入卖出都提醒']]), '这组钱包哪种成交要提醒')}
    ${field('list', '列表行', seg('row', r.row, [['tint', 'tint', '染色', '列表里这组钱包的成交染上组色'], ['dim', 'dim', '淡化', '列表里这组钱包的成交变淡（适合刮刀）'], ['none', 'ban', '不变']]), 'GMGN 列表里这组钱包的成交怎么显示')}
    ${field('msg', '弹出', seg('popup', r.popup, [['bar', 'bar', '顶部', '页面顶部中间弹出'], ['toast', 'toast', '右上', '页面右上角弹出'], ['none', 'silent', '不弹']]), '弹出提醒面板的位置')}
    ${field('pin', '置顶', tog('pin', r.pin) + '<span class="desc">复制到列表最上方</span>')}
    ${field('clock', '持续', `<span class="num"><input type="number" data-k="pinSec" min="1" max="60" value="${safeNum(r.pinSec, 1, 60, 10)}">秒</span><span class="desc">置顶和弹出显示多久</span>`)}
    ${field('dollar', '最低金额', `<span class="num">$<input type="number" data-k="minUsd" min="0" value="${safeNum(r.minUsd, 0, Infinity, 0)}"></span><span class="desc">低于这个金额不提醒</span>`)}
    ${field('music', '提示音', `<select class="grow" data-k="sound"><option value="none" ${r.sound === 'none' ? 'selected' : ''}>静音</option>${SOUNDS.map((s) => `<option value="${s.id}" ${s.id === r.sound ? 'selected' : ''}>${s.name}</option>`).join('')}</select><button class="play" data-act="try" title="试听">${ic('play')}</button>`)}
    ${field('bell', '后台通知', tog('notify', r.notify) + '<span class="desc">页面不在前台时弹系统通知</span>')}
  </div></div>`;
}

function render() {
  $('resonance').checked = S.resonance === true;
  const o=GP.options(S.resonanceOptions);
  $('resSummary').textContent=(o.groups===null?'全部地址':o.groups.length+' 个组')+' · '+GP.duration(o.windowSec)+' · ≥ '+o.threshold+' 钱包';
  $('resSummary').title=$('resSummary').textContent+' · 点击设置共振条件 · 本地缓存 1 小时';
  $('enabled').checked = S.enabled !== false;
  $('volume').value = S.volume ?? 0.7;
  volUi();globalThis.Tide?.status();
  $('cards').innerHTML = S.rules.length ? S.rules.map(card).join('') : '<div class="empty">还没有提醒组</div>';
}
function volUi() {
  const v = Number($('volume').value);
  $('volume').style.setProperty('--p', v * 100 + '%');
  $('volIc').innerHTML = ic(v === 0 ? 'mute' : 'vol');
}

// ---------- 交互 ----------
$('enabled').addEventListener('change', (e) => { S.enabled = e.target.checked; save(true, S.enabled ? '已启用' : '已暂停'); });
$('resonance').addEventListener('change', (e) => {
  S.resonance = e.target.checked;
  save(true, S.resonance ? (S.enabled ? '已开启共振面板' : '已开启，恢复总开关后生效') : '浮窗已隐藏，继续缓存成交');
});
$('volume').addEventListener('input', (e) => { S.volume = Number(e.target.value); volUi(); save(); });
$('volume').addEventListener('change', () => window.__gmgnSounds.play('ding', S.volume));
$('add').addEventListener('click', () => {
  const used = new Set(S.rules.map((r) => r.color));
  const color = (GP.PALETTE.find(([c]) => !used.has(c)) || GP.PALETTE[S.rules.length % 8])[0];
  const r = GP.newRule(S.rules.length, { color, sound: SOUNDS[S.rules.length % SOUNDS.length].id });
  S.rules.push(r); open.add(r.id); render(); save(true, '已添加');
});

$('cards').addEventListener('click', (e) => {
  const c = e.target.closest('.card'); if (!c) return;
  const r = rule(c.dataset.id);
  const segBtn = e.target.closest('.seg button');
  if (segBtn) { r[segBtn.parentElement.dataset.k] = segBtn.dataset.v; render(); save(true); return; }
  if (e.target.closest('.tg')) return;            // 开关由 change 处理
  const a = e.target.closest('[data-act]'); if (!a) return;
  const i = S.rules.indexOf(r);
  switch (a.dataset.act) {
    case 'toggle': open.has(r.id) ? open.delete(r.id) : open.add(r.id); render(); return;
    case 'up': if (i > 0) [S.rules[i - 1], S.rules[i]] = [S.rules[i], S.rules[i - 1]]; break;
    case 'down': if (i < S.rules.length - 1) [S.rules[i + 1], S.rules[i]] = [S.rules[i], S.rules[i + 1]]; break;
    case 'del':
      // 点两下删除：第一下变红，3 秒内再点才删
      if (!a.classList.contains('armed')) {
        e.stopPropagation(); a.classList.add('armed'); a.innerHTML = ic('trash') + '删除';
        setTimeout(() => { if (a.isConnected) { a.classList.remove('armed'); a.innerHTML = ic('trash'); } }, 3000);
        return;
      }
      S.rules.splice(i, 1); e.stopPropagation(); render(); save(true, '已删除'); return;
    case 'color': r.color = a.dataset.v; break;
    case 'try': e.stopPropagation(); window.__gmgnSounds.play(r.sound === 'none' ? 'ding' : r.sound, S.volume ?? 0.7); return;
    default: return;
  }
  e.stopPropagation(); render(); save(true);
});

$('cards').addEventListener('change', (e) => {
  const c = e.target.closest('.card'); if (!c) return;
  const r = rule(c.dataset.id), k = e.target.dataset.k;
  if (!k) return;
  if (k === 'source') {
    const v = e.target.value;
    if (v === 'custom') r.src = 'custom';
    else { const [, ch, gid, ...nm] = v.split(':'); r.src = 'gmgn'; r.chain = ch; r.gid = gid; r.gname = nm.join(':'); }
    render(); save(true); return;
  }
  if (e.target.type === 'checkbox') { r[k] = e.target.checked; render(); save(true); return; }
  if (k === 'sound') { r.sound = e.target.value; if (r.sound !== 'none') window.__gmgnSounds.play(r.sound, S.volume ?? 0.7); save(true); return; }
  if (e.target.type === 'number') { r[k] = k === 'pinSec' ? Math.min(60, Math.max(1, Number(e.target.value) || 10)) : Math.max(0, Number(e.target.value) || 0); e.target.value = r[k]; save(); }
});
$('cards').addEventListener('input', (e) => {
  const c = e.target.closest('.card'); if (!c) return;
  const r = rule(c.dataset.id), k = e.target.dataset.k;
  if (k === 'label' || k === 'list') {
    r[k] = e.target.value; save();
    if (k === 'label') { const node=c.querySelector('.nm');node.toggleAttribute('data-user-name',!!r.label);node.textContent=ruleTitle(r); }
  }
});

// ---------- 状态（问当前标签页里的插件脚本） ----------
function cleanGroups(arr) {
  if (!Array.isArray(arr)) return [];
  return arr.slice(0, 500)
    .filter((g) => g && typeof g === 'object')
    .map((g) => ({
      id: String(g.id ?? '').slice(0, 80),
      name: String(g.name ?? '').slice(0, 120),
      count: safeInt(g.count),
      expected: Number.isSafeInteger(g.expected) && g.expected >= 0 ? g.expected : null,
      chain: typeof g.chain === 'string' && (hasChain(g.chain) || g.chain === '') ? g.chain : ''
    }));
}
function setSt(cls, html) { $('st').className = 'st ' + cls; $('stx').innerHTML = html; }
function solCheckLink(label) {
  const link = document.createElement('a');
  link.href = 'https://gmgn.ai/follow#wtp-check';
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.style.color = 'inherit';
  link.textContent = label;
  return link;
}
function status(reread=false) {
  chrome.tabs.query({ active: true, currentWindow: true }, ([tab]) => {
    if (!tab) return;
    chrome.tabs.sendMessage(tab.id, { type: 'status', reread:reread===true }, (r) => {
      if(typeof RosterUI!=='undefined')RosterUI?.status(chrome.runtime.lastError?null:r,tab.id);
      if (chrome.runtime.lastError || !r) { setSt('', '切到 gmgn.ai 后显示状态（已在的话刷新页面）'); return; }
      if (r.on === undefined) { setSt('', '等待页面就绪…'); return; }
      const groups = cleanGroups(r.groups);
      const nextCounts = r.counts && typeof r.counts === 'object' && !Array.isArray(r.counts) ? r.counts : {};
      const nextLost = r.lost && typeof r.lost === 'object' && !Array.isArray(r.lost) ? r.lost : {};
      // 分组列表变了就刷新下拉框（正在输入时不打断）
      const g = JSON.stringify(groups), cn = JSON.stringify([nextCounts, nextLost]);
      const busy = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
      if ((g !== JSON.stringify(pageGroups) || cn !== JSON.stringify([counts, lost])) && !busy) { pageGroups = groups; counts = nextCounts; lost = nextLost; render(); }
      const nG = groups.length;
      const visible = Array.isArray(r.chains) ? r.chains.filter((c) => hasChain(c)).slice(0, 10) : [];
      const cs = Array.isArray(r.selected) ? r.selected.filter(hasChain) : visible;
      if (JSON.stringify(cs) !== JSON.stringify(curChains)) { curChains = cs; render(); }
      if (nG && !r.diag?.restored?.length && JSON.stringify(cache) !== JSON.stringify(groups)) { cache = groups; chrome.storage.local.set({ walletGroupList: cache }); }
      // 组的链标跟着组里的钱包走（顺便修正之前按网址记错的）
      let fixed = false;
      for (const x of r.diag?.restored?.length?[]:S.rules) {
        if (x.src !== 'gmgn') continue;
        const g = GP.resolveGroup(groups, x);
        if (g?.chain && g.chain !== x.chain) { x.chain = g.chain; fixed = true; }
      }
      if (fixed) { render(); GP.save(S); }
      const chainTag = visible.length ? visible.map(c => chainBadge(c, true)).join(' ') + ' ' : '';
      if (!r.on) setSt('', '已暂停');
      else if (!r.rows && r.diag?.followPage) setSt('warn',chainTag+'查看实时成交请切到「追踪」标签');
      else if (!r.rows) setSt('warn', `${chainTag}${r.scanOk ? `读到 <b>${nG}</b> 个分组 · ` : ''}请打开「追踪 → 钱包追踪」列表`);
      else setSt(r.scanOk ? 'ok' : 'warn',
        `${chainTag}<span class="nw"><b>${nG}</b> 个分组</span> · <span class="nw">提醒 <b>${safeInt(r.total)}</b> 个钱包</span>`);
      const d = r.diag && typeof r.diag === 'object' ? r.diag : {};
      const restored=Array.isArray(d.restored)?d.restored.filter(x=>x==='EVM'||x==='SOL'):[];
      const solGroups = groups.filter(g => g.chain === 'sol' && g.expected != null);
      const countsSol = solGroups.map(g => g.count + '/' + g.expected).join('、');
      const verifiedAt = d.synced && Number.isSafeInteger(d.solVerifiedAt) ? d.solVerifiedAt : 0;
      const checked = verifiedAt ? new Date(verifiedAt).toLocaleString(globalThis.WtpLang?.locale||'zh-CN', {hour12:false}) : '';
      const solReport = (d.synced ? 'SOL 来自追踪页核实名单 · ' : '') +
        (checked ? '上次核对 ' + checked + (d.solReview ? ' · 待核对，沿用旧名单' : '') + ' · ' : '') +
        '本页钱包标签 ' + (d.walletCount ?? '—') + ' · ' + (d.retained ? 'SOL 已收起，使用上次核实名单 · ' : '') + '主链 ' + (d.primary || '—') + ' · SOL 追踪记录 ' + safeInt(d.typedSol) + ' · SOL 侧栏 ' + (countsSol || '未匹配到分组行') + ' · 候选地址 ' + safeInt(d.solCandidates)
        + ' · 组件 ' + safeInt(d.scoped) + (d.limitReached ? ' · 扫描达到上限' : '');
      if (r.on && version && d.build !== version) {
        $('stx').append(document.createElement('br'), '请刷新 GMGN 页面以启用 v' + version);
        $('st').className = 'st warn';
      } else if (r.on && d.followPage && d.solWaiting) {
        const btn=document.createElement('button');
        btn.textContent='重读名单'; btn.id='solReread'; btn.type='button';
        btn.title='重新读取本页钱包，无需刷新 GMGN';
        btn.addEventListener('click',()=>{
          btn.disabled=true; status(true);
          toast('已请求重新读取本页名单');
          setTimeout(()=>status(),500);
        });
        const reason=d.solConflict?'SOL 分组人数未对上':d.walletCounts?.sol?'SOL 名单不完整':'未读到 SOL 成员';
        $('stx').append(document.createElement('br'),reason+' · ',btn);
        if(d.screen==='tracking')$('stx').append(document.createElement('br'),'切到「追踪 → 钱包」展开 SOL 分组，核对本机名单');
        $('st').className='st warn';
      } else if (r.on && d.synced) {
        $('stx').append(document.createElement('br'), 'SOL ' + safeInt(d.walletCounts?.sol) + ' 个钱包 · ');
        if (d.solReview) {
          $('st').className = 'st warn';
          $('stx').append('沿用旧名单 · ', solCheckLink('重新核对 SOL'));
        } else {
          $('stx').append('已从追踪页同步');
        }
      } else if (r.on && (visible.includes('sol') || d.primary === 'sol' || S.rules.some(x=>x.on && x.chain === 'sol')) &&
                 !d.walletCounts?.sol && !solGroups.length) {
        const link = d.followPage?document.createTextNode('请展开左侧 SOL 分组'):solCheckLink(GP.windows?'去「追踪 → 钱包」核对':'打开追踪页核对 SOL');
        $('stx').append(document.createElement('br'), '未读到 SOL 名单 · ', link);
        $('st').className = 'st warn';
      } else if (r.on && solGroups.some(g => g.count !== g.expected)) {
        $('stx').append(document.createElement('br'), 'SOL 分组人数不一致，请保持侧栏展开');
        $('st').className = 'st warn';
      }
      if(r.on&&restored.length){
        $('stx').append(document.createElement('br'),restored.join(' / ')+' 使用本机名单 · ',solCheckLink('重新核对'));
      }
      if (r.on && !restored.includes('SOL') && !d.synced && d.walletCounts?.sol) {
        $('stx').append(document.createElement('br'), '已读 SOL ' + safeInt(d.walletCounts.sol) +
          ' · EVM ' + safeInt(d.walletCounts.evm) + (d.retained ? ' · SOL 已收起' : ''));
      }
      const dt = (v, fb = '—') => esc(String(v == null || v === '' ? fb : v).slice(0, 500));
      $('diag').innerHTML = `${dt(r.info, '')}<br>${dt(solReport)}<br>分组：${dt(d.groups)}<br>钱包 ${dt(d.wallets)}（SOL ${dt(d.walletCounts?.sol)} / EVM ${dt(d.walletCounts?.evm)}${d.walletCounts?.tron ? ' / TRON ' + dt(d.walletCounts.tron) : ''}），钱包对象 ${dt(d.walletObjs)}，扫描节点 ${dt(d.fibers)}<br>钱包字段：${dt(d.keys)}<br>分组字段样例：${dt(d.g)}<br>读到备注 ${dt(d.remarks)} 条（${dt(d.markDiag, '备注表 —')}${d.remarkMaps ? `，备注字典 ${dt(d.remarkMaps)} 个` : ''}）<br>最近一条提醒：${dt(d.lastName)}`;
      if (d.followPage) {
        const source=restored.includes('SOL')?'本机名单':d.solSource==='counter'?'钱包计数对应的成员表':d.solSource==='table'?'钱包组件成员表':
          d.retained?'本页已核对名单':d.walletCounts?.sol?'页面记录':d.solConflict?'分组人数不一致':'未找到可核对的成员表';
        $('diag').append(document.createElement('br'),'SOL 来源 · '+source+' · 计数源 '+safeInt(d.solCounters));
      }
      if(d.rosterStatus)$('diag').append(document.createElement('br'),'名单核对 · '+String(d.rosterStatus).slice(0,250));
      if (d.resonance) $('diag').append(document.createElement('br'), '共振面板 · ' + String(d.resonance).slice(0,180));
    });
  });
}

GP.load((s) => {
  S = s;
  const initial=S.rules.find(r=>r.gname==='高手')||S.rules[0];
  if(initial)open.add(initial.id);
  applyTheme(); render(); status();
  setInterval(status, 2000);
});
chrome.storage.onChanged.addListener((_c, area) => {
  // 另一个窗口（弹窗 / 侧边栏）改了设置时同步过来；自己正在输入时不打断
  if (area !== 'local') return;
  if(_c.walletGroupList&&!_c.walletGroupList.newValue)cache=[];
  if(Object.keys(_c).every(k=>k.startsWith('roster')||k.startsWith('pve')||k.startsWith('tide')||k.startsWith('call')))return;
  const busy = document.activeElement && /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
  if (!busy) GP.load((s) => { if (JSON.stringify(s) !== JSON.stringify(S)) { S = s; applyTheme(); render(); } });
});
