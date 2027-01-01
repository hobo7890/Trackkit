// Statistik-Tab und Spieler-Fenster

import { renderTrendSvg } from './chart.js';
import { matchesTimeFilter, isPrivateOrCompletedTripEntry } from './filters.js';
import { formatEur, formatSignedEur, animateNumber } from './i18n.js';
import { renderRecordCard } from './record.js';
import { state } from './state.js';
import { formatDateTime, escapeHtml, showToast } from './utils.js';

function syncStatsDependentFilters() {
  var sTime = document.getElementById('statsTimeFilter');
  var sLoc = document.getElementById('statsLocationFilter');
  var sGame = document.getElementById('statsGameFilter');
  if (!sTime || !sLoc || !sGame) return;

  var tFilter = sTime.value || 'all';
  var prevLoc = sLoc.value || 'all';
  var prevGame = sGame.value || 'all';
  var now = new Date();

  // 1. Basis: eigene private / abgeschlossene Trip-Einträge im gewählten Zeitraum
  var byTime = state.entries.filter(function (item) {
    return isPrivateOrCompletedTripEntry(item) && matchesTimeFilter(item, tFilter, now);
  });

  // 2. Anbieter-Dropdown anhand des Zeitraums befüllen
  var locSet = {};
  byTime.forEach(function (item) {
    if (item.location) locSet[item.location] = true;
  });
  var availLocs = Object.keys(locSet).sort(function (a, b) { return a.localeCompare(b, 'de'); });
  sLoc.innerHTML = '<option value="all">Alle Anbieter</option>' + availLocs.map(function (l) {
    return '<option value="' + escapeHtml(l) + '">' + escapeHtml(l) + '</option>';
  }).join('');
  sLoc.value = availLocs.indexOf(prevLoc) !== -1 ? prevLoc : 'all';

  // 3. Spiele-Dropdown anhand von Zeitraum + gewähltem Anbieter befüllen
  var activeLoc = sLoc.value;
  var gameSet = {};
  byTime.forEach(function (item) {
    if (activeLoc !== 'all' && item.location !== activeLoc) return;
    var cleanGame = String(item.note || '').replace(/\s*\(Split\)$/i, '').trim();
    if (cleanGame) gameSet[cleanGame] = true;
  });
  var availGames = Object.keys(gameSet).sort(function (a, b) { return a.localeCompare(b, 'de'); });
  sGame.innerHTML = '<option value="all">Alle Spiele</option>' + availGames.map(function (g) {
    return '<option value="' + escapeHtml(g) + '">' + escapeHtml(g) + '</option>';
  }).join('');
  sGame.value = availGames.indexOf(prevGame) !== -1 ? prevGame : 'all';
}

var sTimeEl = document.getElementById('statsTimeFilter');
var sLocEl = document.getElementById('statsLocationFilter');
var sGameEl = document.getElementById('statsGameFilter');
var resetStatsBtn = document.getElementById('resetStatsFiltersBtn');

if (sTimeEl) {
  sTimeEl.addEventListener('change', function () {
    syncStatsDependentFilters();
    renderOverview();
  });
}
if (sLocEl) {
  sLocEl.addEventListener('change', function () {
    syncStatsDependentFilters();
    renderOverview();
  });
}
if (sGameEl) {
  sGameEl.addEventListener('change', renderOverview);
}
if (resetStatsBtn) {
  resetStatsBtn.addEventListener('click', function () {
    if (sTimeEl) sTimeEl.value = 'all';
    if (sLocEl) sLocEl.value = 'all';
    if (sGameEl) sGameEl.value = 'all';
    syncStatsDependentFilters();
    renderOverview();
    showToast('Filter zurückgesetzt');
  });
}

function getFilteredStatsEntries() {
  var tFilter = (document.getElementById('statsTimeFilter') && document.getElementById('statsTimeFilter').value) || 'all';
  var lFilter = (document.getElementById('statsLocationFilter') && document.getElementById('statsLocationFilter').value) || 'all';
  var gFilter = (document.getElementById('statsGameFilter') && document.getElementById('statsGameFilter').value) || 'all';
  var now = new Date();
  return state.entries.filter(function (item) {
    if (!isPrivateOrCompletedTripEntry(item)) return false;
    if (lFilter !== 'all' && item.location !== lFilter) return false;
    if (gFilter !== 'all') {
      var itemNote = String(item.note || '').replace(/\s*\(Split\)$/i, '').trim();
      if (itemNote !== gFilter) return false;
    }
    if (tFilter === 'today') return new Date(item.timestamp).toDateString() === now.toDateString();
    if (tFilter === 'month') { var d2 = new Date(item.timestamp); return d2.getMonth() === now.getMonth() && d2.getFullYear() === now.getFullYear(); }
    return true;
  });
}

function syncStatsFilterVisuals(filteredCount) {
  var sTime = document.getElementById('statsTimeFilter');
  var sLoc = document.getElementById('statsLocationFilter');
  var sGame = document.getElementById('statsGameFilter');
  var resetBtn = document.getElementById('resetStatsFiltersBtn');
  var bar = document.getElementById('statsActiveFilterBar');
  var summaryEl = document.getElementById('statsActiveFilterSummary');
  var countEl = document.getElementById('statsActiveFilterCount');

  var activeParts = [];
  [sTime, sLoc, sGame].forEach(function (sel) {
    if (!sel) return;
    sel.classList.remove('active-emerald', 'border-emerald-500/60');
    var isActive = sel.value !== 'all';
    if (isActive && sel.selectedOptions && sel.selectedOptions[0]) {
      activeParts.push(sel.selectedOptions[0].textContent);
    }
  });

  var hasAnyFilter = activeParts.length > 0;
  if (resetBtn) {
    resetBtn.classList.remove('active-emerald', 'border-emerald-500/50', 'bg-emerald-500/15', 'text-emerald-300');
  }

  if (bar) {
    bar.classList.toggle('hidden', !hasAnyFilter);
    bar.classList.toggle('flex', hasAnyFilter);
    if (hasAnyFilter) {
      if (summaryEl) summaryEl.textContent = 'Aktiv: ' + activeParts.join(' · ');
      if (countEl) countEl.textContent = filteredCount + (filteredCount === 1 ? ' Treffer' : ' Treffer');
    }
  }
}

export function renderOverview() {
  syncStatsDependentFilters();
  var list = getFilteredStatsEntries(), totalDep = 0, totalRes = 0, baseDep = 0, hasRes = false;
  syncStatsFilterVisuals(list.length);
  list.forEach(function (x) { totalDep += Number(x.amount) || 0; if (x.result !== null && x.result !== undefined) { hasRes = true; totalRes += Number(x.result) || 0; baseDep += Number(x.amount) || 0; } });
  animateNumber(document.getElementById('statGroupDeposit'), totalDep, false);
  document.getElementById('statGroupCount').textContent = list.length + (list.length === 1 ? ' Eintrag' : ' Einträge');
  animateNumber(document.getElementById('statGroupResults'), totalRes, false);
  var banner = document.getElementById('statResultsBanner');
  if (hasRes) {
    banner.classList.remove('hidden');
    var net = totalRes - baseDep, netEl = document.getElementById('statResultsNet');
    netEl.className = 'mt-1 text-lg font-semibold tabular-nums ' + (net >= 0 ? 'text-emerald-300' : 'text-rose-300');
    animateNumber(netEl, net, true);
  } else { banner.classList.add('hidden'); }
  renderRecordCard('recordCardOverview', list);
  renderTrendSvg('groupTrendChart', 'groupChartBadge', list);
  var map = {};
  list.forEach(function (x) {
    if (!map[x.player]) map[x.player] = { name: x.player, dep: 0, res: 0, base: 0, count: 0 };
    map[x.player].dep += Number(x.amount) || 0; map[x.player].count += 1;
    if (x.result !== null && x.result !== undefined) { map[x.player].res += Number(x.result) || 0; map[x.player].base += Number(x.amount) || 0; }
  });
  var rows = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return (b.res - b.base) - (a.res - a.base); });
  var lb = document.getElementById('leaderboardList');
  // Eine Rangliste gibt es erst ab zwei angelegten Spielern
  lb.parentElement.classList.toggle('hidden', state.players.length < 2);
  if (!rows.length) { lb.innerHTML = '<div class="p-5 text-center text-xs text-zinc-500">Noch keine Spieler-Statistiken vorhanden.</div>'; return; }
  lb.innerHTML = rows.map(function (r, idx) {
    var net = r.res - r.base;
    return '<button type="button" data-player-stats="' + escapeHtml(r.name) + '" class="player-stat-row flex w-full items-center justify-between px-4 py-3.5 text-left hover:bg-zinc-800/50"><div class="flex items-center gap-3"><span class="w-5 text-xs font-semibold text-zinc-500">' + (idx + 1) + '.</span><div><p class="text-sm font-semibold text-zinc-100">' + escapeHtml(r.name) + '</p><p class="text-[11px] text-zinc-500">Einzahlungen: ' + formatEur(r.dep) + ' · ' + r.count + 'x</p></div></div><span class="text-sm font-semibold tabular-nums ' + (net >= 0 ? 'text-emerald-300' : 'text-rose-300') + '">' + formatSignedEur(net) + '</span></button>';
  }).join('');
}

document.getElementById('leaderboardList').addEventListener('click', function (e) {
  var row = e.target.closest('.player-stat-row');
  if (!row) return;
  var name = row.getAttribute('data-player-stats');

  var sTime = document.getElementById('statsTimeFilter');
  var sLoc = document.getElementById('statsLocationFilter');
  var sGame = document.getElementById('statsGameFilter');

  var tLabel = sTime && sTime.selectedOptions[0] ? sTime.selectedOptions[0].textContent : 'Alle Zeit';
  var lLabel = sLoc && sLoc.selectedOptions[0] ? sLoc.selectedOptions[0].textContent : 'Alle Anbieter';
  var gLabel = sGame && sGame.selectedOptions[0] ? sGame.selectedOptions[0].textContent : 'Alle Spiele';
  var subtitle = tLabel + ' · ' + lLabel + ' · ' + gLabel;

  openStatsModal(
    name,
    'Statistik',
    getFilteredStatsEntries().filter(function (x) { return x.player === name; }),
    subtitle
  );
});

const playerStatsModal = document.getElementById('playerStatsModal');

export function openStatsModal(title, badgeText, list, subtitleText) {
  var dep = 0, res = 0, base = 0, byLoc = {};
  list.forEach(function (x) {
    dep += Number(x.amount) || 0;
    if (!byLoc[x.location]) byLoc[x.location] = { dep: 0, res: 0, base: 0 };
    byLoc[x.location].dep += Number(x.amount) || 0;
    if (x.result !== null && x.result !== undefined) {
      res += Number(x.result) || 0;
      base += Number(x.amount) || 0;
      byLoc[x.location].res += Number(x.result) || 0;
      byLoc[x.location].base += Number(x.amount) || 0;
    }
  });
  var net = res - base;
  document.getElementById('playerModalName').textContent = title;
  document.getElementById('playerModalBadge').textContent = badgeText;
  var subEl = document.getElementById('playerModalSubtitle');
  if (subEl) {
    var rawSub = subtitleText || 'Alle Zeit · Alle Anbieter · Alle Spiele';
    var parts = String(rawSub).split('·').map(function (p) { return p.trim(); }).filter(Boolean);
    subEl.innerHTML = parts.map(function (part) {
      return '<span class="inline-flex items-center rounded-md border border-zinc-700/90 bg-[#0a0a0c] px-2.5 py-0.5 text-xs font-medium tracking-tight text-zinc-200">' +
        escapeHtml(part) +
      '</span>';
    }).join('');
  }
  animateNumber(document.getElementById('pStatDeposit'), dep, false);
  animateNumber(document.getElementById('pStatResults'), res, false);
  var netEl = document.getElementById('pStatNet');
  netEl.className = 'mt-1.5 text-base font-semibold tabular-nums ' + (net >= 0 ? 'text-emerald-300' : 'text-rose-300');
  animateNumber(netEl, net, true);
  document.getElementById('pStatCount').textContent = String(list.length);
  animateNumber(document.getElementById('pStatAvg'), list.length ? dep / list.length : 0, false);
  renderTrendSvg('playerTrendChart', 'playerChartBadge', list);

  var locKeys = Object.keys(byLoc);
  document.getElementById('playerLocationBreakdown').innerHTML = locKeys.length ? locKeys.map(function (k) {
    var lNet = byLoc[k].res - byLoc[k].base;
    return '<div class="flex items-center justify-between px-3.5 py-2.5 text-xs">' +
      '<span class="font-medium text-zinc-200">' + escapeHtml(k) + '</span>' +
      '<span class="tabular-nums ' + (lNet >= 0 ? 'text-emerald-300' : 'text-rose-300') + '">' + formatSignedEur(lNet) + '</span>' +
    '</div>';
  }).join('') : '<div class="p-3 text-xs text-zinc-500">Keine Daten</div>';

  document.getElementById('playerRecentEntries').innerHTML = list.slice(0, 10).map(function (x) {
    var resPart = (x.result !== null && x.result !== undefined)
      ? ' · <span class="text-amber-400">Aus: ' + formatEur(x.result) + '</span>'
      : '';
    return '<div class="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-[#0a0a0c] px-3.5 py-2.5 text-xs">' +
      '<div class="min-w-0 truncate"><span class="font-medium text-zinc-200">' + escapeHtml(x.location) + '</span>' +
      (x.note ? ' · <span class="text-zinc-400">' + escapeHtml(x.note) + '</span>' : '') +
      ' <span class="text-[10px] text-zinc-500">' + formatDateTime(x.timestamp) + '</span></div>' +
      '<span class="shrink-0 tabular-nums text-sky-400">Ein: ' + formatEur(x.amount) + resPart + '</span>' +
    '</div>';
  }).join('') || '<div class="text-xs text-zinc-500">Keine Einträge</div>';

  playerStatsModal.classList.remove('hidden');
  playerStatsModal.classList.add('flex');
}

function closePlayerModal() {
  playerStatsModal.classList.add('hidden');
  playerStatsModal.classList.remove('flex');
}
document.getElementById('closePlayerModalBtn').addEventListener('click', closePlayerModal);
document.getElementById('closePlayerModalFooterBtn').addEventListener('click', closePlayerModal);
playerStatsModal.addEventListener('click', function (e) { if (e.target === playerStatsModal) closePlayerModal(); });
