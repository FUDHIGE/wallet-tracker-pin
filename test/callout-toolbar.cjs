const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const worker=fs.readFileSync('callout-entry.js','utf8');
const manifest=JSON.parse(fs.readFileSync('manifest.json'));
assert(!manifest.action.default_popup);
assert.equal(manifest.side_panel.default_path,'popup.html?side=1');
async function test(supported){
 let popup,registered;
 const chrome={action:{setPopup:async p=>{popup=p.popup}},sidePanel:supported?{setPanelBehavior:async o=>{registered=o.openPanelOnActionClick}}:undefined};
 await vm.runInNewContext(worker,{chrome,importScripts(){}});
 await new Promise(resolve=>setImmediate(resolve));
 if(supported)assert(registered);
 assert.equal(popup,supported?'':'popup.html')
}
Promise.all([test(true),test(false)]).then(()=>console.log('toolbar behavior OK'))
