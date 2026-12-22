const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

async function load(browser, saved) {
  const data = {...saved};
  const api = {
    i18n: {getUILanguage: () => browser},
    storage: {
      local: {get: async () => ({...data}), set: async update => Object.assign(data, update)},
      onChanged: {addListener(fn) { api.change = fn; }}
    }
  };
  const ctx = vm.createContext({chrome: api});
  for (const name of ['en.js', 'lang.js']) {
    vm.runInContext(fs.readFileSync(path.resolve(__dirname, '../i18n', name), 'utf8'), ctx);
  }
  await ctx.WtpLang.ready;
  return {lang: ctx.WtpLang, data, change: api.change};
}
for (const [browser, saved, choice, english] of [
  ['zh-CN', {}, 'auto', false],
  ['en-US', {}, 'auto', true],
  ['fr-FR', {}, 'auto', true],
  ['en-US', {theme: 'light'}, 'zh-CN', false],
  ['zh-CN', {theme: 'dark', wtpLanguage:'en'}, 'en', true],
  ['en-US', {wtpLanguage:'zh-CN'}, 'zh-CN', false]
]) {
  test('Locale ' + browser + ' with ' + JSON.stringify(saved), async () => {
    const {lang, data} = await load(browser, saved);
    assert.equal(lang.en, english);
    assert.equal(lang.text('猫宁'), english ? 'GM' : '猫宁');
    assert.equal(lang.text('古耐'), english ? 'GN' : '古耐');
    assert.equal(data.wtpLanguage, choice);
    assert.equal(lang.text('全局设置'), english ? 'Settings' : '全局设置');
  });
}
test('Language updates follow local preference changes only', async () => {
  const {lang, change} = await load('en-US', {theme:'dark'});
  change({wtpLanguage:{newValue:'en'}}, 'session');
  assert.equal(lang.en, false);
  change({wtpLanguage:{newValue:'en'}}, 'local');
  assert.equal(lang.text('贴身盯防'), 'Wallet Watch');
  change({wtpLanguage:{newValue:'zh-CN'}}, 'local');
  assert.equal(lang.text('贴身盯防'), '贴身盯防');
});
