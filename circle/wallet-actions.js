'use strict'
// The server never receives a local group name, note or watch preference.
const walletActions=(()=>{
  const supported=chain=>walletNets.includes(chain)
  function check(chain,address){
    if(!supported(chain)||typeof address!=='string'||!validAddress(chain,address))
      throw Error('请检查钱包网络和完整地址')
    return networks.normalize(chain,address)
  }
  async function local(op,chain,address,groupId){
    if(!insidePanel||!parent.CircleHost?.walletAction)
      throw Error('请从插件的群组侧边栏操作')
    address=check(chain,address)
    try{
      return await parent.CircleHost.walletAction(window,op,networks.slug(chain),address,groupId)
    }catch(e){
      if(e?.message&&/[\u3400-\u9fff]/.test(e.message))throw Error(e.message)
      throw Error('未能访问本机名单，请重新打开侧边栏再试')
    }
  }
  return {
    async status(chain,address){
      if(!insidePanel||!supported(chain)||chrome.extension.inIncognitoContext)
        return {groups:[],watched:false,canWatch:false}
      return local('status',chain,address)
    },
    async alert(chain,address,groupId){return local('alert',chain,address,groupId)},
    async watch(chain,address){return local('watch',chain,address)},
    async open(chain,address){
      address=check(chain,address)
      const url='https://gmgn.ai/'+networks.slug(chain)+'/address/'+address
      if(!extensionPage){window.open(url,'_blank','noopener,noreferrer');return}
      try{
        const tabs=await chrome.tabs.query({currentWindow:true,url:url+'*'})
        const found=tabs.find(t=>!t.incognito&&(t.pendingUrl||t.url||'').split(/[?#]/)[0].replace(/\/$/,'')===url)
        if(found&&await chrome.tabs.update(found.id,{active:true}).catch(()=>null))return
        await chrome.tabs.create({url})
      }catch{throw Error('未能打开 GMGN 钱包详情，请稍后重试')}
    }
  }
})()
