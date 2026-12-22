// The original worker and all its listeners remain intact.
importScripts('i18n/en.js','i18n/lang.js');
importScripts('background.js');
importScripts('callout-ai.js','callout-pump.js','callout-worker.js');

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
