// Authentication lives inside the extension shell. Direct visits must reuse
// the same gate, including when an older bookmark opens a group document.
if (location.protocol==='chrome-extension:' && window===top) {
  location.replace(chrome.runtime.getURL('popup.html?side=1'))
}
