'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const {readFileSync}=require('node:fs')
const {runInNewContext}=require('node:vm')
const path=require('node:path')

// No real browser, account or storage. Run the exact page and worker scripts
// against separate JS globals, using the extension's real message dispatch.
function load(...names){
  return names.map(name=>readFileSync(path.join(__dirname,'..',name+'.js'),'utf8')).join('\n;\n')
}
const pageSource=load('config','pve-shared','settings-backup')
const workerSource=load('pve-shared','settings-backup','pve-worker')
const a='0x'+'ab'.repeat(20), b='0x'+'34'.repeat(20), c='0x'+'56'.repeat(20)
const person='night.v1.1.1.user.discussionOnly.v1'
function environment(){
  const id='test',origin='chrome-extension://'+id
  const from={id,url:origin+'/popup.html?side=1',frameId:0}
  const disk={
    enabled:false,resonance:false,pveEnabled:false,wtpLanguage:'en',theme:'dark',volume:0.5,
    rules:[{id:'r1',src:'custom',label:'示例',list:a+' 关注',minUsd:13.25,ignored:'SECRET'}],
    resonanceOptions:{groups:['foo'],windowSec:100,unknown:'SECRET'},resonancePopped:true,
    pveWallets:[{id:'bsc:'+a,net:'bsc',address:a,last:{ts:99,symbol:'SECRET'},picks:[b],hiddenTokens:[c],filter:false}],
    callCfg:{wallet:b,on:false,auto:true,seconds:30,picture:false,secret:'SECRET'},
    callAiBox:'SECRET',manual:'SECRET',rosterEvm:'SECRET',history:'SECRET',session:'SECRET',
    tideTabs:['watch','rules'],tideUsageGateV1:'SECRET',tideUsageDecisionsV2:{entries:{fixture:'off'}}
  }
  const prefs=new Map([[person,'1'],['night.v1.1.1.user','SECRET']])
  const state={key:person,writes:0,blocked:false,fail:false}
  const local={
    async get(keys){
      assert.ok(Array.isArray(keys))
      return structuredClone(Object.fromEntries(keys.filter(k=>Object.hasOwn(disk,k)).map(k=>[k,disk[k]])))
    },
    async set(patch){
      if(state.fail)throw Error('storage full')
      Object.assign(disk,structuredClone(patch))
      state.writes++
    }
  }
  const localStorage={
    getItem:(key)=>prefs.get(key)??null,
    setItem:(key,v)=>{if(state.blocked)throw Error('blocked');prefs.set(key,v)},
    removeItem:(key)=>{if(state.blocked)throw Error('blocked');prefs.delete(key)}
  }
  let handle
  async function post(m,s=from){
    return new Promise(resolve=>{
      if(!handle(structuredClone(m),s,resolve))resolve(null)
    })
  }
  const storage={local,session:{async get(){return {}}},onChanged:{addListener(){}}}
  const runtime={id,getURL:(path)=>origin+'/'+path,onMessage:{addListener(fn){handle=fn}},sendMessage:post}
  const ignored={addListener(){}}
  const chrome={storage,runtime,tabs:{onRemoved:ignored},permissions:{onRemoved:ignored},alarms:{onAlarm:ignored}}
  runInNewContext(workerSource,{chrome,TextEncoder,clearTimeout,PveVault:{async record(){return null}},PveAPI:{}})
  const frame={contentWindow:{currentDiscussionPreferenceKey:()=>state.key}}
  const page={chrome,TextEncoder,document:{querySelector:()=>frame},localStorage,navigator:{locks:{request:(_,fn)=>fn()}}}
  runInNewContext(pageSource,page)
  const api=page.WtpBackup
  return {api,disk,prefs,post,from,state}
}
test('设置备份只导出白名单和当前登录群偏好，兼容部分字段缺失的旧规则',async()=>{
  const {api,state}=environment()
  const data=await api.capture(),raw=JSON.stringify(data)
  assert.doesNotMatch(raw,/SECRET|tideUsage|callAiBox|night\.v1|session|pveEnabled|"wallet"|rosterEvm|enabled|last/)
  assert.deepEqual(JSON.parse(raw),structuredClone(api.parse('\uFEFF'+raw)))
  assert.equal(data.sections.rules.rules[0].list,a+' 关注')
  assert.equal(data.sections.rules.rules[0].pinSec,10)
  assert.deepEqual(Array.from(data.sections.general.tideTabs),['watch','rules','signals','compose','circle','chainTools','hotSearch'])
  const legacy=JSON.parse(raw)
  legacy.sections.general.tideTabs=legacy.sections.general.tideTabs.slice(0,5)
  assert.deepEqual(Array.from(api.parse(JSON.stringify(legacy)).sections.general.tideTabs),Array.from(data.sections.general.tideTabs))
  assert.equal(data.sections.group.discussionOnly,true)
  assert.equal(data.sections.resonance.resonanceOptions.windowSec,100)
  state.key=''
  assert.equal(api.groupKey(),'')
  assert.equal((await api.capture()).sections.group,undefined)
  assert.equal(state.writes,0)
})
test('按分类恢复，保留现有发布开关、绑定地址、密钥、运行控制及同一地址的最新交易',async()=>{
  const {api,state,disk,prefs}=environment()
  const data=api.parse(JSON.stringify(await api.capture()))
  const other=structuredClone(data)
  other.sections.rules.rules[0].list=c+' 新备注'
  other.sections.callout.seconds=10
  other.sections.general.wtpLanguage='zh-CN'
  other.sections.watch.pveWallets.push({...other.sections.watch.pveWallets[0],net:'eth'})
  other.sections.group.discussionOnly=false
  disk.callCfg.wallet=c
  await api.restore(other,['watch','rules','callout','resonance'])
  assert.equal(state.writes,1)
  assert.equal(disk.rules[0].list,c+' 新备注')
  assert.equal(disk.wtpLanguage,'en')
  assert.equal(disk.callCfg.wallet,c)
  assert.equal(disk.callCfg.seconds,10)
  assert.equal(disk.callCfg.on,false)
  assert.equal(disk.callCfg.secret,'SECRET')
  assert.equal(disk.callAiBox,'SECRET')
  assert.equal(disk.pveWallets[0].last.ts,99)
  assert.equal(disk.pveWallets[1].id,'eth:'+a)
  assert.equal(disk.pveWallets[1].last,undefined)
  assert.deepEqual(disk.pveWallets[1].picks,[b])
  assert.equal(disk.pveWallets[1].filter,false)
  assert.deepEqual(disk.tideUsageDecisionsV2,{entries:{fixture:'off'}})
  assert.equal(disk.enabled,false)
  assert.equal(disk.pveEnabled,false)
  assert.equal(disk.resonance,false)
  assert.equal(prefs.get(person),'1')
  await api.restore(other,['group'],api.groupKey())
  assert.equal(state.writes,1)
  assert.equal(prefs.has(person),false)
  assert.equal(prefs.get('night.v1.1.1.user'),'SECRET')
})
test('恢复名单与后台已有钱包操作顺序一致，替换后新增钱包不会带回已移除地址',async()=>{
  const {api,disk,post}=environment()
  const data=await api.capture()
  data.sections.watch.pveWallets=[]
  await api.restore(data,['watch'])
  assert.equal(disk.pveWallets.length,0)
  assert.equal((await post({pve:'add',net:'bsc',address:c})).ok,true)
  assert.deepEqual(disk.pveWallets.map((w)=>w.address),[c])
})
test('拒绝未知字段、无效网络或地址、异常数量、重复 ID、原型属性、不支持版本及超大文件',async()=>{
  const {api,state,prefs}=environment()
  const good=await api.capture()
  const attacks=[
    d=>d.version=999,d=>d.format='unknown',d=>d.createdAt='today',d=>d.sections={},
    d=>d.sections.general.tideUsageDecisionsV2={},d=>d.sections.general.enabled=true,d=>d.sections.general.volume=3,d=>d.sections.general.tideTabs.fill('watch'),
    d=>d.sections.rules.rules[0].color='NONE',d=>d.sections.rules.rules[0].id='constructor',
    d=>d.sections.rules.rules.push(d.sections.rules.rules[0]),d=>d.sections.rules.rules[0].sound='invalid',
    d=>d.sections.watch.pveWallets[0].net='other',d=>d.sections.watch.pveWallets[0].picks=[a,b,c,a],
    d=>d.sections.watch.pveWallets[0].hiddenTokens=[a,a],d=>d.sections.watch.pveWallets[0].address='bad',
    d=>d.sections.watch.pveWallets[0].last={ts:0},d=>d.sections.watch.pveWallets.push(d.sections.watch.pveWallets[0]),
    d=>d.sections.callout.wallet=b,d=>d.sections.callout.on=true,d=>d.sections.callout.seconds=1,
    d=>d.sections.group.id=5,d=>d.sections.group.discussionOnly='true',d=>d.sections.resonance.resonanceOptions.windowSec=-1,
    d=>d.sections.resonance.resonanceLayout.width=4000,d=>d.sections.resonance.resonanceOptions.groups=[{}]
  ]
  for(const update of attacks){
    const bad=structuredClone(good);update(bad)
    assert.throws(()=>api.parse(JSON.stringify(bad)))
    await assert.rejects(api.restore(bad,['rules','group'],api.groupKey()))
  }
  assert.throws(()=>api.parse(JSON.stringify(good).replace('"version":','"__proto__":{},"version":')))
  assert.throws(()=>api.parse('['))
  assert.throws(()=>api.parse(' '.repeat(api.maxBytes+1)))
  assert.throws(()=>api.parse('中'.repeat(2_000_000)))
  await assert.rejects(api.restore(good,[]))
  await assert.rejects(api.restore(good,['enabled']))
  assert.equal(state.writes,0)
  assert.equal(prefs.get(person),'1')
})
test('预览后换账号、存储受限、写入失败均不留半份设置',async()=>{
  const {api,disk,prefs,state}=environment()
  const data=await api.capture()
  const before=structuredClone(disk)
  data.sections.group.discussionOnly=false
  data.sections.general.theme='light'
  for(const [key,blocked,fail] of [[person+'other',false,false],['',false,false],[person,true,false],[person,false,true]]){
    Object.assign(state,{key,blocked,fail})
    await assert.rejects(api.restore(data,['group','general'],person))
    assert.deepEqual(disk,before)
    assert.equal(prefs.get(person),'1')
  }
  assert.equal(state.writes,0)
})
test('后台仅接受插件自身的顶层设置页请求，重新校验每个分类且拒绝群组写入',async()=>{
  const {api,state,from,post}=environment()
  const backup=await api.capture(), m={pve:'restoreSettings',backup}
  assert.equal((await post(m)).ok,false)
  delete backup.sections.group
  for(const sender of [{...from,url:'https://gmgn.ai/'},{...from,frameId:1},{...from,id:'other'},
    {...from,tab:{incognito:true}},{...from,url:from.url.replace('popup.html?side=1','pve-settings.html')}]){
    assert.equal(await post(m,sender),null)
  }
  backup.sections.callout.on=true
  assert.equal((await post(m)).ok,false)
  assert.equal(state.writes,0)
})

test('显示密度按选项备份，旧备份恢复不覆盖本机的选择',async()=>{
  const {disk,api}=environment()
  disk.displayDensity='large'
  const file=await api.capture()
  assert.equal(file.sections.general.displayDensity,'large')
  disk.displayDensity='compact'
  await api.restore(file,['general'],person)
  assert.equal(disk.displayDensity,'large')
  delete file.sections.general.displayDensity
  disk.displayDensity='comfort'
  await api.restore(file,['general'],person)
  assert.equal(disk.displayDensity,'comfort')
  file.sections.general.displayDensity='unknown'
  assert.throws(()=>api.parse(JSON.stringify(file)))
})
