// Filter-Helfer für Verlauf, Statistik und Freunde

import { state } from './state.js';
import { escapeHtml } from './utils.js';


export function getAllGames() {
  var map = {};
  state.games.forEach(function (g) { if (g) map[g] = true; });
  // Ohne den Zusatz "(Split)", sonst steht dasselbe Spiel doppelt in den Vorschlägen
  state.entries.forEach(function (e) {
    var game = String(e.note || '').replace(/\s*\(Split\)$/i, '').trim();
    if (game && game !== 'Split') map[game] = true;
  });
  return Object.keys(map);
}

export function matchesTimeFilter(item, tFilter, now) {
  if (tFilter === 'today') {
    return new Date(item.timestamp).toDateString() === now.toDateString();
  }
  if (tFilter === 'month') {
    var d = new Date(item.timestamp);
    return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
  }
  return true;
}

export function isPrivateOrCompletedTripEntry(x) {
  return !x.groupId || x.entryType === 'trip_summary';
}

export function syncLocationFilters() {
  var opts = '<option value="all">Alle Anbieter</option>' + state.locations.map(function (l) { return '<option value="' + escapeHtml(l) + '">' + escapeHtml(l) + '</option>'; }).join('');
  var fLoc = document.getElementById('feedLocationFilter'), sLoc = document.getElementById('statsLocationFilter');
  var prevF = fLoc.value, prevS = sLoc.value;
  fLoc.innerHTML = opts; sLoc.innerHTML = opts;
  if (state.locations.indexOf(prevF) !== -1) fLoc.value = prevF;
  if (state.locations.indexOf(prevS) !== -1) sLoc.value = prevS;
}
export function syncPlayerFilter() {
  var allGames = getAllGames().sort(function (a, b) { return a.localeCompare(b, 'de'); });
  var gameOpts = '<option value="all">Alle Spiele</option>' + allGames.map(function (g) {
    return '<option value="' + escapeHtml(g) + '">' + escapeHtml(g) + '</option>';
  }).join('');
  var fGame = document.getElementById('feedGameFilter');
  var sGame = document.getElementById('statsGameFilter');
  if (fGame) {
    var prevF = fGame.value;
    fGame.innerHTML = gameOpts;
    if (allGames.indexOf(prevF) !== -1) fGame.value = prevF;
  }
  if (sGame) {
    var prevS = sGame.value;
    sGame.innerHTML = gameOpts;
    if (allGames.indexOf(prevS) !== -1) sGame.value = prevS;
  }
}
