// js/99-init.js for depository-tracking.vercel.app only (scripts/build_depository_site.py puts it in place of
// dashboard/js/99-init.js). The site shows CDSL alone (AB, 5 Dec 2026). Exchanges, the other brokers and MTF are not loaded: their scripts are left out of index.html and the
// broker views other than CDSL's are dropped here before the switch is built.

// The CDSL model, then the daily transaction tracker ('cdsl', js/30-brokers.js; live CDSL runs from 5 Dec 2026), each
// with its pill text under the sidebar's CDSL heading.
const DEPOSITORY_VIEWS = ['cdsl-model', 'cdsl'];
const DEPOSITORY_PILLS = { 'cdsl-model': 'P&L model', cdsl: 'Transaction tracker' };

async function init() {
  const views = VIEW_MODES.brokers.views;
  const kept = {};
  DEPOSITORY_VIEWS.forEach(id => { if (views[id]) kept[id] = Object.assign(views[id], { pill: DEPOSITORY_PILLS[id] }); });
  VIEW_MODES.brokers.views = kept;
  Object.keys(VIEW_MODES).forEach(m => { if (m !== 'brokers') VIEW_MODES[m].views = {}; });
  LAST_KEY.exchanges = null;

  initActiveAria();
  initModeSwitch();
  document.getElementById('modeSwitch').hidden = true;   // one mode only
  if (DEPOSITORY_VIEWS.length < 2) document.getElementById('brokerPill').style.display = 'none';   // one view: no switch
  await switchExchange('broker:' + DEPOSITORY_VIEWS[0]);
}

function startDashboard() {
  const failed = typeof SCRIPT_LOAD_ERRORS === 'undefined' ? ['00-core.js'] : SCRIPT_LOAD_ERRORS.slice();
  if (typeof recordScriptLoadError === 'function') window.removeEventListener('error', recordScriptLoadError, true);
  if (typeof Chart === 'undefined') failed.unshift('Chart.js');
  if (!failed.length) { init(); return; }
  console.error('Dashboard not started; failed to load:', failed);
  document.getElementById('loadingText').textContent =
    `Part of the dashboard failed to load (${failed.join('; ')}). Reload the page; if this persists, a deploy may be in progress.`;
  const actions = document.getElementById('loadingActions');
  actions.innerHTML = '<button type="button" class="loading-btn loading-btn--primary">Reload</button>';
  actions.hidden = false;
  actions.firstChild.onclick = () => location.reload();
  document.getElementById('loadingOverlay').classList.add('visible', 'is-error');
}

startDashboard();
