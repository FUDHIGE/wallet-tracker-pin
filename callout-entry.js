// The original worker and all its listeners remain intact.
importScripts('i18n/en.js','i18n/lang.js');
importScripts('account-worker.js');
importScripts('chain/trace-settings.js','chain/read-quota.js');
importScripts('background.js');
importScripts('callout-net.js','callout-ai.js','callout-account.js','callout-pump.js','callout-restart.js','callout-worker.js','callout-recovery.js');
importScripts('chain/ledger.js','chain/engine.js','chain/worker.js');

importScripts('chain/hunt-db.js','chain/hunt-api.js',
  'chain/hunt-scan.js','chain/hunt-watch.js','chain/hunt-worker.js');

// Chrome handles the toolbar gesture directly, including the first click after an update.
async function configureToolbar(){
  try{
    await chrome.sidePanel.setPanelBehavior({openPanelOnActionClick:true});
    await chrome.action.setPopup({popup:''});
  }catch{
    // Browsers without the native side panel can still open the compact controls.
    await chrome.action.setPopup({popup:'popup.html'}).catch(()=>{});
  }
}
configureToolbar();

importScripts('hot/data.js','hot/worker.js');
