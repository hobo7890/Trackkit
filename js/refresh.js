// Holt Änderungen von anderen (Freundschaftsanfragen, Trip-Einträge …) ohne Neuladen der Seite

import { sb } from './supabase.js';
import { state } from './state.js';
import { renderGroupDetail, renderGroupsList } from './trips.js';

const EVERY_MS = 15000;
// Nur auf reinen Anzeige-Seiten, damit beim Ausfüllen nichts verspringt
const LIVE_TABS = ['add', 'feed', 'overview', 'friends', 'friends-manage', 'groups', 'group-detail'];

let lastData = null;
let busy = false;

function isBusy() {
  const active = document.activeElement;
  return document.hidden ||
    !state.currentUser ||
    LIVE_TABS.indexOf(state.activeTab) === -1 ||
    (active && /^(INPUT|SELECT|TEXTAREA)$/.test(active.tagName)) ||
    Boolean(document.querySelector('[id$="Modal"]:not(.hidden)'));
}

export function initRefresh({ loadAllData }) {
  async function refresh() {
    if (busy || isBusy()) return;
    busy = true;
    try {
      const results = await Promise.all(['entries', 'friendships', 'groups', 'group_members', 'profiles', 'trip_expenses']
        .map(function (table) { return sb.from(table).select('*').order('id'); })
        .concat(sb.rpc('visible_split_slots').order('id')));
      // Bei Funkloch nichts anfassen, sonst würde die Ansicht geleert
      if (results.some(function (r) { return r.error; })) return;
      const data = JSON.stringify(results.map(function (r) { return r.data; }));
      if (data === lastData || isBusy()) return;

      const filters = Array.from(document.querySelectorAll('select[id$="Filter"]'))
        .map(function (el) { return [el, el.value]; });
      await loadAllData();
      filters.forEach(function (f) {
        if (f[0].value !== f[1]) {
          f[0].value = f[1];
          f[0].dispatchEvent(new Event('change'));
        }
      });
      if (state.activeTab === 'groups') renderGroupsList();
      if (state.activeTab === 'group-detail' && state.activeGroupId) renderGroupDetail(state.activeGroupId);
      lastData = data;
    } catch (e) {
      console.warn('Aktualisieren fehlgeschlagen', e);
    } finally {
      busy = false;
    }
  }

  setInterval(refresh, EVERY_MS);
  // Sofort, wenn man zur App zurückkehrt
  document.addEventListener('visibilitychange', refresh);
  window.addEventListener('focus', refresh);
}
