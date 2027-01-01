(() => {
  'use strict';
  // Retire only the old scanner's timer and session state. Its local
  // configuration and reports, the shared API settings and other alarms stay.
  // Safe to repeat after a worker restart, including an interrupted upgrade.
  chrome.alarms.clear('bscHunterHourly').catch(() => {});
  chrome.storage.session.remove(['bscHunterKey', 'bscHunterAuto', 'bscHunterReport']).catch(() => {});
})();
