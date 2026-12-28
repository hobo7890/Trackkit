// Filter-Helfer für Verlauf, Statistik und Freunde

import { state } from './state.js';

export function getAllGames() {
  var map = {};
  state.games.forEach(function (g) { if (g) map[g] = true; });
  state.entries.forEach(function (e) { if (e.note) map[e.note] = true; });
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
