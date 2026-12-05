// The CDSL site's init(): scripts/build_depository_site.py puts it in place of init() in dashboard/js/99-init.js
// (startDashboard, the load check, is kept as is). Only the CDSL views: the P&L model, then the daily transaction tracker
// ('cdsl', js/30-brokers.js), each with its pill text under the sidebar's CDSL heading. Other broker views are dropped
// before the switch is built; exchange and MTF scripts are not loaded at all.
const DEPOSITORY_VIEWS = ['cdsl-model', 'cdsl'];
const DEPOSITORY_PILLS = { 'cdsl-model': 'P&L model', cdsl: 'Transaction tracker' };

async function init() {
  const views = VIEW_MODES.brokers.views;
  const kept = {};
  DEPOSITORY_VIEWS.forEach(id => { if (views[id]) kept[id] = Object.assign(views[id], { pill: DEPOSITORY_PILLS[id] }); });
  VIEW_MODES.brokers.views = kept;
  initActiveAria();
  initModeSwitch();
  document.getElementById('modeSwitch').hidden = true;   // one mode only
  await switchExchange('broker:' + DEPOSITORY_VIEWS[0]);
}
