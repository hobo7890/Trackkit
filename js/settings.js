// Einstellungen: Spieler, Anbieter, Spiele, Import und Backup

import { renderPlayerChips, renderLocationButtons } from './entry.js';
import { syncLocationFilters, syncPlayerFilter } from './filters.js';
import { MAX_PRIMARY_LOCATIONS, state } from './state.js';
import { sb, clearStoredSession } from './supabase.js';
import { openConfirm } from './ui.js';
import { safeReadLS, roundCents, escapeHtml, showToast } from './utils.js';

// loadAllData kommt aus main.js und wird beim Start übergeben
let loadAllData;
export function initSettings(deps) {
  loadAllData = deps.loadAllData;
}

var LS_PLAYERS = 'sessionlog_players_v1';
var LS_LOCATIONS = 'sessionlog_locations_v2';
var LS_PRIMARY = 'sessionlog_primary_locations_v1';
var LS_GAMES = 'sessionlog_games_v1';
var LS_ENTRIES = 'sessionlog_entries_v1';

export function checkLocalImportBanner() {
  var banner = document.getElementById('localImportBanner');
  var hasLocal = safeReadLS(LS_ENTRIES, []).length > 0 || safeReadLS(LS_PLAYERS, []).length > 0 || safeReadLS(LS_LOCATIONS, []).length > 0;
  var cloudEmpty = state.entries.length === 0 && state.players.length === 0 && state.locations.length === 0;
  banner.classList.toggle('hidden', !(hasLocal && cloudEmpty));
}

export function renderSettings() {
  document.getElementById('settingsPlayersList').innerHTML = state.players.length ? state.players.map(function (p) { return '<li class="flex items-center justify-between py-2.5 text-xs"><span class="font-medium text-zinc-200">' + escapeHtml(p) + '</span><button type="button" data-rm-player="' + escapeHtml(p) + '" class="rm-player text-zinc-500 hover:text-rose-300">Entfernen</button></li>'; }).join('') : '<li class="py-3 text-xs text-zinc-500">Noch keine Spieler angelegt.</li>';
  var countBadge = document.getElementById('primaryCountBadge');
  if (countBadge) { countBadge.textContent = state.primaryLocations.length + ' / ' + MAX_PRIMARY_LOCATIONS + ' Standard'; countBadge.className = 'rounded-full border px-2.5 py-0.5 text-[11px] font-medium tabular-nums ' + (state.primaryLocations.length > 0 ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-400'); }
  document.getElementById('settingsLocationsList').innerHTML = state.locations.length ? state.locations.map(function (l) {
    var isPrimary = state.primaryLocations.indexOf(l) !== -1;
    return '<li class="flex items-center justify-between gap-2 py-2.5 text-xs"><span class="truncate font-medium text-zinc-200">' + escapeHtml(l) + '</span><div class="flex shrink-0 items-center gap-2"><button type="button" data-toggle-primary="' + escapeHtml(l) + '" class="toggle-primary rounded-lg border px-2.5 py-1 text-[11px] font-medium ' + (isPrimary ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-400 hover:border-zinc-600 hover:text-zinc-200') + '">' + (isPrimary ? '★ Standard' : '☆ Als Standard') + '</button><button type="button" data-rm-loc="' + escapeHtml(l) + '" class="rm-loc text-zinc-500 hover:text-rose-300">Entfernen</button></div></li>';
  }).join('') : '<li class="py-3 text-xs text-zinc-500">Noch keine Anbieter angelegt.</li>';
  document.getElementById('settingsGamesList').innerHTML = state.games.map(function (g) { return '<li class="flex items-center justify-between py-2 text-xs"><span class="text-zinc-200">' + escapeHtml(g) + '</span><button type="button" data-rm-game="' + escapeHtml(g) + '" class="rm-game text-zinc-500 hover:text-rose-300">Entfernen</button></li>'; }).join('');
}

document.getElementById('displayNameForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  if (!state.currentUser) return;
  var inp = document.getElementById('displayNameInput'), btn = document.getElementById('displayNameBtn');
  var name = (inp.value || '').trim();
  if (!name) { showToast('Bitte gib einen Anzeigenamen ein', true); inp.focus(); return; }
  var oldName = state.myProfile && state.myProfile.display_name;
  btn.disabled = true;
  try {
    // Profil und Namenskopien ändert die Datenbank (supabase/rename_display_name.sql)
    var res = await sb.rpc('rename_display_name', { p_name: name });
    if (res.error) {
      console.error(res.error);
      showToast('Name konnte nicht gespeichert werden. Bitte versuch es erneut.', true);
      return;
    }
    if (state.myProfile) state.myProfile.display_name = name;
    if (!res.data && state.selectedPlayer === oldName) state.selectedPlayer = name;
    inp.value = name;
    document.getElementById('sidebarUserName').textContent = name;
    document.getElementById('mobileUserName').textContent = name;
    var authRes = await sb.auth.updateUser({ data: { display_name: name } });
    await loadAllData();
    if (authRes.error) {
      console.error(authRes.error);
      showToast('Name nur teilweise gespeichert. Bitte nochmal speichern.', true);
      return;
    }
    showToast(res.data ? 'Name gespeichert. Spieler „' + name + '“ gab es schon, alte Einträge bleiben getrennt.' : 'Name gespeichert');
  } catch (err) {
    console.error(err);
    showToast('Keine Verbindung. Bitte prüfe das Internet und versuch es erneut.', true);
  } finally {
    btn.disabled = false;
  }
});

document.getElementById('addPlayerForm').addEventListener('submit', async function (e) {
  e.preventDefault(); var inp = document.getElementById('newPlayerInput'), name = (inp.value || '').trim();
  if (!name || !state.currentUser) return;
  if (state.players.indexOf(name) === -1) {
    var res = await sb.from('players').insert({ user_id: state.currentUser.id, name: name });
    if (res.error) { showToast('Fehler: ' + res.error.message, true); return; }
    state.players.push(name); if (!state.selectedPlayer) state.selectedPlayer = name;
  }
  inp.value = ''; renderPlayerChips(); syncPlayerFilter(); renderSettings(); showToast('Spieler hinzugefügt');
});
document.getElementById('settingsPlayersList').addEventListener('click', async function (e) {
  var btn = e.target.closest('.rm-player'); if (!btn || !state.currentUser) return;
  var name = btn.getAttribute('data-rm-player');
  await sb.from('players').delete().eq('user_id', state.currentUser.id).eq('name', name);
  state.players = state.players.filter(function (p) { return p !== name; });
  renderPlayerChips(); syncPlayerFilter(); renderSettings();
});
document.getElementById('addLocationForm').addEventListener('submit', async function (e) {
  e.preventDefault(); var inp = document.getElementById('newLocationInput'), loc = (inp.value || '').trim();
  if (!loc || !state.currentUser) return;
  if (state.locations.indexOf(loc) === -1) {
    var res = await sb.from('locations').insert({ user_id: state.currentUser.id, name: loc, is_primary: false });
    if (res.error) { showToast('Fehler: ' + res.error.message, true); return; }
    state.locations.push(loc); if (!state.selectedLocation) state.selectedLocation = loc;
  }
  inp.value = ''; renderLocationButtons(); syncLocationFilters(); renderSettings(); showToast('Anbieter hinzugefügt');
});
document.getElementById('settingsLocationsList').addEventListener('click', async function (e) {
  if (!state.currentUser) return;
  var tBtn = e.target.closest('.toggle-primary');
  if (tBtn) {
    var targetLoc = tBtn.getAttribute('data-toggle-primary'), idx = state.primaryLocations.indexOf(targetLoc), newVal = idx === -1;
    if (newVal && state.primaryLocations.length >= MAX_PRIMARY_LOCATIONS) { showToast('Maximal 3 Standard-Anbieter möglich', true); return; }
    await sb.from('locations').update({ is_primary: newVal }).eq('user_id', state.currentUser.id).eq('name', targetLoc);
    if (newVal) state.primaryLocations.push(targetLoc); else state.primaryLocations.splice(idx, 1);
    renderLocationButtons(); renderSettings(); return;
  }
  var btn = e.target.closest('.rm-loc'); if (!btn) return;
  var loc = btn.getAttribute('data-rm-loc');
  await sb.from('locations').delete().eq('user_id', state.currentUser.id).eq('name', loc);
  state.locations = state.locations.filter(function (l) { return l !== loc; }); state.primaryLocations = state.primaryLocations.filter(function (l) { return l !== loc; });
  renderLocationButtons(); syncLocationFilters(); renderSettings();
});
document.getElementById('addGameForm').addEventListener('submit', async function (e) {
  e.preventDefault(); var inp = document.getElementById('newGameInput'), g = (inp.value || '').trim();
  if (!g || !state.currentUser) return;
  if (state.games.indexOf(g) === -1) { await sb.from('games').insert({ user_id: state.currentUser.id, name: g }); state.games.unshift(g); }
  inp.value = ''; renderSettings(); showToast('Spiel hinzugefügt');
});
document.getElementById('settingsGamesList').addEventListener('click', async function (e) {
  var btn = e.target.closest('.rm-game'); if (!btn || !state.currentUser) return;
  var g = btn.getAttribute('data-rm-game');
  await sb.from('games').delete().eq('user_id', state.currentUser.id).eq('name', g);
  state.games = state.games.filter(function (x) { return x !== g; }); renderSettings();
});

document.getElementById('dismissLocalBtn').addEventListener('click', function () { document.getElementById('localImportBanner').classList.add('hidden'); });
// Speichert Zeilen und merkt sich, was nicht geklappt hat
async function insertRows(table, label, failed, rows) {
  var res = await sb.from(table).insert(rows);
  if (res.error) { console.error(table, res.error); failed.push(label); }
}

document.getElementById('importLocalBtn').addEventListener('click', async function () {
  if (!state.currentUser) return;
  var uid = state.currentUser.id;
  var pList = safeReadLS(LS_PLAYERS, []), lList = safeReadLS(LS_LOCATIONS, []), primList = safeReadLS(LS_PRIMARY, []), gList = safeReadLS(LS_GAMES, []), eList = safeReadLS(LS_ENTRIES, []);
  var failed = [];
  if (pList.length) await insertRows('players', 'Spieler', failed, pList.map(function (n) { return { user_id: uid, name: n }; }));
  if (lList.length) await insertRows('locations', 'Anbieter', failed, lList.map(function (n) { return { user_id: uid, name: n, is_primary: primList.indexOf(n) !== -1 }; }));
  if (gList.length) await insertRows('games', 'Spiele', failed, gList.map(function (n) { return { user_id: uid, name: n }; }));
  if (eList.length) await insertRows('entries', 'Einträge', failed, eList.map(function (x) { return { user_id: uid, player_name: x.player || 'Spieler', type: x.type || 'deposit', amount: roundCents(x.amount || 0), location_name: x.location || 'Anbieter', note: x.note || '', result: x.result !== null && x.result !== undefined ? roundCents(x.result) : null, split_group_id: x.splitGroupId || null, timestamp: x.timestamp || new Date().toISOString() }; }));
  // Bei Fehlern bleibt der Hinweis stehen und die alten Daten bleiben im Browser
  if (failed.length) { await loadAllData(); showToast('Nicht übernommen: ' + failed.join(', '), true); return; }
  document.getElementById('localImportBanner').classList.add('hidden');
  await loadAllData(); showToast('Alte Daten übernommen!');
});

document.getElementById('exportBackupBtn').addEventListener('click', function () {
  var blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), players: state.players, locations: state.locations, primaryLocations: state.primaryLocations, games: state.games, entries: state.entries }, null, 2)], { type: 'application/json' });
  var url = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = url; a.download = 'trackkit-backup-' + new Date().toISOString().slice(0, 10) + '.json';
  document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url); showToast('Backup exportiert');
});
var importBackupInput = document.getElementById('importBackupInput');
document.getElementById('importBackupBtn').addEventListener('click', function () { importBackupInput.click(); });
importBackupInput.addEventListener('change', function (e) {
  var file = e.target.files && e.target.files[0]; if (!file || !state.currentUser) return;
  var reader = new FileReader();
  reader.onload = async function () {
    try {
      var data = JSON.parse(String(reader.result || '{}'));
      if (!Array.isArray(data.entries)) { showToast('Ungültiges Format', true); return; }
      var uid = state.currentUser.id;
      var failed = [];
      if (Array.isArray(data.players) && data.players.length) await insertRows('players', 'Spieler', failed, data.players.map(function (n) { return { user_id: uid, name: n }; }));
      if (Array.isArray(data.locations) && data.locations.length) await insertRows('locations', 'Anbieter', failed, data.locations.map(function (n) { return { user_id: uid, name: n, is_primary: Array.isArray(data.primaryLocations) && data.primaryLocations.indexOf(n) !== -1 }; }));
      if (Array.isArray(data.games) && data.games.length) await insertRows('games', 'Spiele', failed, data.games.map(function (n) { return { user_id: uid, name: n }; }));
      await insertRows('entries', 'Einträge', failed, data.entries.map(function (x) { return { user_id: uid, player_name: x.player || 'Spieler', type: x.type || 'deposit', amount: roundCents(x.amount || 0), location_name: x.location || 'Anbieter', note: x.note || '', result: x.result !== null && x.result !== undefined ? roundCents(x.result) : null, split_group_id: x.splitGroupId || null, timestamp: x.timestamp || new Date().toISOString() }; }));
      if (failed.length) { await loadAllData(); showToast('Nicht importiert: ' + failed.join(', '), true); return; }
      await loadAllData(); showToast('Backup importiert');
    } catch (err) { showToast('Fehler beim Import', true); }
  };
  reader.readAsText(file); importBackupInput.value = '';
});
document.getElementById('resetAllBtn').addEventListener('click', function () {
  openConfirm('Alle Cloud-Daten löschen?', 'Alle eigenen Einträge, Spieler, Anbieter und Spiele werden gelöscht.', async function () {
    if (!state.currentUser) return; var uid = state.currentUser.id;
    var results = await Promise.all([sb.from('entries').delete().eq('user_id', uid), sb.from('players').delete().eq('user_id', uid), sb.from('locations').delete().eq('user_id', uid), sb.from('games').delete().eq('user_id', uid), sb.from('record_wins').delete().eq('user_id', uid)]);
    await loadAllData(); 
    var error = results.map(function (r) { return r.error; }).find(Boolean);
    if (error) { console.error(error); showToast('Nicht alles gelöscht: ' + error.message, true); return; }
    showToast('Zurückgesetzt', true);
  });
});

// Konto löschen: erst nach dem Wort LÖSCHEN, abgemeldet wird nur bei Erfolg
var deleteModal = document.getElementById('deleteAccountModal');
var deleteInput = document.getElementById('deleteAccountInput');
var deleteConfirmBtn = document.getElementById('confirmDeleteAccountBtn');
var deleteError = document.getElementById('deleteAccountError');
var deleting = false;

function confirmTyped() { return deleteInput.value.trim().toUpperCase() === 'LÖSCHEN'; }
function toggleDeleteModal(open) {
  if (deleting) return;
  deleteModal.classList.toggle('hidden', !open);
  deleteModal.classList.toggle('flex', open);
  deleteInput.value = '';
  deleteConfirmBtn.disabled = true;
  deleteError.classList.add('hidden');
}
document.getElementById('deleteAccountBtn').addEventListener('click', function () { toggleDeleteModal(true); });
document.getElementById('cancelDeleteAccountBtn').addEventListener('click', function () { toggleDeleteModal(false); });
deleteModal.addEventListener('click', function (e) { if (e.target === deleteModal) toggleDeleteModal(false); });
deleteInput.addEventListener('input', function () { deleteConfirmBtn.disabled = !confirmTyped(); });

document.getElementById('deleteAccountForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  if (deleting || !state.currentUser || !confirmTyped()) return;
  var uid = state.currentUser.id;
  deleting = true;
  deleteConfirmBtn.disabled = true;
  deleteConfirmBtn.textContent = 'Wird gelöscht…';
  deleteError.classList.add('hidden');
  var error;
  try { error = (await sb.rpc('delete_my_account', { p_confirm: 'LÖSCHEN' })).error; }
  catch (err) { error = err; }
  if (error) {
    console.error(error);
    deleting = false;
    deleteConfirmBtn.disabled = false;
    deleteConfirmBtn.textContent = 'Endgültig löschen';
    deleteError.textContent = 'Dein Konto wurde nicht gelöscht. Bitte prüfe die Verbindung und versuch es erneut.';
    deleteError.classList.remove('hidden');
    showToast('Konto konnte nicht gelöscht werden', true);
    return;
  }
  // Alles, was dieser Browser zum Account gemerkt hat
  try {
    ['trackkit_hidden_friends_', 'trackkit_entry_mode_'].forEach(function (key) { localStorage.removeItem(key + uid); });
    localStorage.removeItem('trackkit_last_tab_v1');
    sessionStorage.setItem('trackkit_account_deleted', '1');
  } catch (err) {}
  clearStoredSession();
  // Neu laden leert auch alles, was noch im Speicher steht
  window.location.replace(window.location.pathname);
});
