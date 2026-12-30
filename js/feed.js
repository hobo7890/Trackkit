// Verlauf: Liste, Filter, Wetten auswerten und Löschen

import { isSportsbookLocation } from './entry.js';
import { matchesTimeFilter, isPrivateOrCompletedTripEntry } from './filters.js';
import { formatEur, formatSignedEur } from './i18n.js';
import { state } from './state.js';
import { renderOverview } from './stats.js';
import { sb } from './supabase.js';
import { openConfirm } from './ui.js';
import { roundCents, formatDateTime, escapeHtml, showToast } from './utils.js';

// switchTab kommt aus main.js und wird beim Start übergeben
let switchTab, loadAllData;
export function initFeed(deps) {
  switchTab = deps.switchTab;
  loadAllData = deps.loadAllData;
}

function sharedSplit(gid) { return (state.sharedSplits || {})[gid] || null; }

// Einsatz, Ergebnis und Notiz der ganzen Wette. Bei geteilten Splits zählt der ganze Topf
function betInfo(gid) {
  var s = sharedSplit(gid);
  if (s) return { amount: Number(s.total_amount), note: s.note, result: s.total_result === null ? null : Number(s.total_result) };
  var rows = state.entries.filter(function (x) { return x.splitGroupId === gid; });
  if (!rows.length) return null;
  var has = rows.some(function (x) { return x.result !== null && x.result !== undefined; });
  return {
    amount: rows.reduce(function (a, x) { return a + (Number(x.amount) || 0); }, 0),
    note: String(rows[0].note || '').replace(/\s*\(Split\)$/i, '').trim(),
    result: has ? rows.reduce(function (a, x) { return a + (Number(x.result) || 0); }, 0) : null
  };
}

function splitLink(code) {
  return window.location.origin + window.location.pathname + '?split=' + encodeURIComponent(code);
}

// Alle Plätze eines geteilten Splits, aufgebaut wie die Zeilen eines lokalen Splits
function sharedPeople(s) {
  var uid = state.currentUser ? state.currentUser.id : '';
  return s.slots.map(function (x) {
    var other = x.user_id !== s.owner_id;
    var profile = other && x.user_id && state.friendProfilesMap[x.user_id];
    var isFriend = state.friendships.some(function (f) {
      return f.status === 'accepted' && (f.requester_id === x.user_id || f.addressee_id === x.user_id);
    });
    return {
      player: x.is_free ? 'Freier Platz' : ((profile && profile.display_name) || x.player_name || 'Gelöschter Account'),
      amount: Number(x.amount),
      result: x.result == null ? null : Number(x.result),
      // Markiert wird nur, wer mit eigenem Account dabei ist
      tag: other && x.user_id && x.user_id !== uid ? (isFriend ? 'Freund' : 'Per Link') : '',
      code: x.invite_code
    };
  });
}

function greenTag(text) {
  return '<span class="rounded-md border border-emerald-500/40 bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-300">' + text + '</span>';
}

// Trip-Name als Verweis, aber nur wenn es den beendeten Trip noch gibt
function locationBadge(item) {
  var cls = 'rounded-md border px-2 py-0.5 text-[10px] ';
  var gid = item.entryType === 'trip_summary' ? (item.tripSummaryGroupId || item.groupId) : null;
  var trip = gid && state.userGroups.find(function (g) { return g.id === gid && g.status === 'closed'; });
  if (!trip) return '<span class="' + cls + 'border-zinc-800 bg-[#0a0a0c] text-zinc-400">' + escapeHtml(item.location) + '</span>';
  // Der unsichtbare Rand oben und unten macht den Knopf am Handy leichter zu treffen
  return '<button type="button" data-open-trip="' + escapeHtml(trip.id) + '" title="Trip ansehen" class="open-trip -my-2 py-2">' +
    '<span class="' + cls + 'inline-block border-emerald-500/40 bg-emerald-500/10 text-emerald-300">' + escapeHtml(item.location) + ' ›</span>' +
  '</button>';
}

// Suche über das Lupen-Symbol
var feedSearchBtn = document.getElementById('feedSearchBtn');
var feedSearchInput = document.getElementById('feedSearchInput');

function setFeedSearch(open) {
  feedSearchInput.classList.toggle('hidden', !open);
  feedSearchBtn.classList.toggle('text-emerald-300', open);
  feedSearchBtn.setAttribute('aria-expanded', String(open));
  if (!open) feedSearchInput.value = '';
}
feedSearchBtn.addEventListener('click', function () {
  var open = feedSearchInput.classList.contains('hidden');
  setFeedSearch(open);
  if (open) feedSearchInput.focus();
  renderFeed();
});
feedSearchInput.addEventListener('input', function () { renderFeed(); });

function matchesFeedSearch(item, query) {
  var text = [item.player, item.location, item.note, item.splitGroupId ? 'split' : '',
    formatDateTime(item.timestamp), formatEur(item.amount),
    item.result === null || item.result === undefined ? '' : formatEur(item.result)].join(' ');
  return text.toLowerCase().indexOf(query) !== -1;
}

function syncFeedDependentFilters() {
  var fTime = document.getElementById('feedTimeFilter');
  var fLoc = document.getElementById('feedLocationFilter');
  var fGame = document.getElementById('feedGameFilter');
  if (!fTime || !fLoc || !fGame) return;

  var tFilter = fTime.value || 'all';
  var prevLoc = fLoc.value || 'all';
  var prevGame = fGame.value || 'all';
  var now = new Date();

  // 1. Einträge im gewählten Zeitraum
  var byTime = state.entries.filter(function (item) {
    return isPrivateOrCompletedTripEntry(item) && matchesTimeFilter(item, tFilter, now);
  });

  // 2. Anbieter-Dropdown aus diesen Einträgen befüllen
  var locSet = {};
  byTime.forEach(function (item) {
    if (item.location) locSet[item.location] = true;
  });
  var availLocs = Object.keys(locSet).sort(function (a, b) { return a.localeCompare(b, 'de'); });
  fLoc.innerHTML = '<option value="all">Alle Anbieter</option>' + availLocs.map(function (l) {
    return '<option value="' + escapeHtml(l) + '">' + escapeHtml(l) + '</option>';
  }).join('');
  fLoc.value = availLocs.indexOf(prevLoc) !== -1 ? prevLoc : 'all';

  // 3. Spiele-Dropdown anhand von Zeitraum + gewähltem Anbieter befüllen
  var activeLoc = fLoc.value;
  var gameSet = {};
  byTime.forEach(function (item) {
    if (activeLoc !== 'all' && item.location !== activeLoc) return;
    var cleanGame = String(item.note || '').replace(/\s*\(Split\)$/i, '').trim();
    if (cleanGame) gameSet[cleanGame] = true;
  });
  var availGames = Object.keys(gameSet).sort(function (a, b) { return a.localeCompare(b, 'de'); });
  fGame.innerHTML = '<option value="all">Alle Spiele</option>' + availGames.map(function (g) {
    return '<option value="' + escapeHtml(g) + '">' + escapeHtml(g) + '</option>';
  }).join('');
  fGame.value = availGames.indexOf(prevGame) !== -1 ? prevGame : 'all';
}

document.getElementById('feedTimeFilter').addEventListener('change', function () {
  syncFeedDependentFilters();
  renderFeed();
});
document.getElementById('feedLocationFilter').addEventListener('change', function () {
  syncFeedDependentFilters();
  renderFeed();
});
document.getElementById('feedGameFilter').addEventListener('change', renderFeed);
document.getElementById('resetFeedFiltersBtn').addEventListener('click', function () {
  var fTime = document.getElementById('feedTimeFilter');
  var fLoc = document.getElementById('feedLocationFilter');
  var fGame = document.getElementById('feedGameFilter');
  if (fTime) fTime.value = 'all';
  if (fLoc) fLoc.value = 'all';
  if (fGame) fGame.value = 'all';
  setFeedSearch(false);
  syncFeedDependentFilters();
  renderFeed();
  showToast('Filter zurückgesetzt');
});
export function renderFeed() {
  syncFeedDependentFilters();
  var tFilter = (document.getElementById('feedTimeFilter') && document.getElementById('feedTimeFilter').value) || 'all';
  var lFilter = (document.getElementById('feedLocationFilter') && document.getElementById('feedLocationFilter').value) || 'all';
  var gFilter = (document.getElementById('feedGameFilter') && document.getElementById('feedGameFilter').value) || 'all';
  var now = new Date();
  var list = state.entries.filter(function (item) {
    if (!isPrivateOrCompletedTripEntry(item)) return false;
    if (lFilter !== 'all' && item.location !== lFilter) return false;
    if (gFilter !== 'all') {
      var itemNote = String(item.note || '').replace(/\s*\(Split\)$/i, '').trim();
      if (itemNote !== gFilter) return false;
    }
    if (tFilter === 'today') {
      if (new Date(item.timestamp).toDateString() !== now.toDateString()) return false;
    } else if (tFilter === 'month') {
      var d2 = new Date(item.timestamp);
      if (d2.getMonth() !== now.getMonth() || d2.getFullYear() !== now.getFullYear()) return false;
    }
    return true;
  });

  var container = document.getElementById('feedList');
  var query = feedSearchInput.value.trim().toLowerCase();
  if (query) {
    // Passt ein Teil eines Splits, bleibt der ganze Split sichtbar
    var hits = {};
    list.forEach(function (x) { if (matchesFeedSearch(x, query)) hits[x.splitGroupId || x.id] = true; });
    list = list.filter(function (x) { return hits[x.splitGroupId || x.id]; });
    if (!list.length) {
      container.innerHTML = '<div class="p-3 text-center text-xs text-zinc-500">Keine Treffer.</div>';
      return;
    }
  }
  if (!list.length) {
    container.innerHTML = '<div class="rounded-2xl border border-zinc-800 bg-[#111115]/95 p-6 text-center text-xs text-zinc-500">Noch keine Einträge vorhanden.</div>';
    return;
  }
  var groups = [], groupMap = {};
  list.forEach(function (item) {
    if (item.splitGroupId) {
      if (!groupMap[item.splitGroupId]) {
        groupMap[item.splitGroupId] = { isSplit: true, id: item.splitGroupId, items: [] };
        groups.push(groupMap[item.splitGroupId]);
      }
      groupMap[item.splitGroupId].items.push(item);
    } else {
      groups.push({ isSplit: false, item: item });
    }
  });

  container.innerHTML = groups.map(function (grp, idx) {
    var delay = Math.min(idx * 40, 400);
    if (!grp.isSplit) {
      var item = grp.item, resHtml = '';
      if (item.result !== null && item.result !== undefined) {
        var diff = Number(item.result) - Number(item.amount);
        resHtml = '<span class="text-xs font-semibold tabular-nums text-amber-400">Auszahlung: ' + formatEur(item.result) + '</span>' +
          '<span class="text-xs font-semibold tabular-nums ' + (diff >= 0 ? 'text-emerald-300' : 'text-rose-300') + '">(' + formatSignedEur(diff) + ')</span>';
      }
      var isSportsEntry =
        isSportsbookLocation(item.location) ||
        /\b(Einzelwette|Kombiwette|Cashout)\b/i.test(String(item.note || '').trim()) ||
        /@\s*\d+(?:[.,]\d+)?/.test(String(item.note || ''));
      var settleBtn = '';
      if (isSportsEntry) {
        var hasResult = item.result !== null && item.result !== undefined;
        var maxWinFeed = getEntryPotentialWin(item);
        var validCashoutAmount = hasResult &&
          Number(item.result) > 0 &&
          (maxWinFeed === null || Number(item.result) < maxWinFeed);
        var isCashoutBet = validCashoutAmount && /\bCashout\b/i.test(String(item.note || ''));
        var settleLabel = 'Wette auswerten';
        var settleCls = 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20';

        if (hasResult) {
          if (isCashoutBet) {
            settleLabel = 'Cashout';
            settleCls = 'border-zinc-600/60 bg-zinc-800/80 text-zinc-300 hover:bg-zinc-700/80';
          } else if (Number(item.result) > Number(item.amount)) {
            settleLabel = 'Wette gewonnen';
            settleCls = 'border-amber-400/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25';
          } else {
            settleLabel = 'Wette verloren';
            settleCls = 'border-rose-500/45 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25';
          }
        }

        settleBtn = '<button type="button" data-settle="' + escapeHtml(item.id) + '" class="settle-bet shrink-0 rounded-lg border ' + settleCls + ' px-2.5 py-1.5 text-[11px] font-medium">' +
          escapeHtml(settleLabel) +
        '</button>';
      }
      return '<div style="animation-delay:' + delay + 'ms" class="feed-item-anim flex items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-[#111115]/95 p-3.5 backdrop-blur-sm">' +
        '<div class="min-w-0">' +
          '<div class="flex flex-wrap items-center gap-2">' +
            '<span class="text-sm font-semibold text-zinc-100">' + escapeHtml(item.player) + '</span>' +
            locationBadge(item) +
            '<span class="text-[11px] text-zinc-500">' + formatDateTime(item.timestamp) + '</span>' +
          '</div>' +
          '<div class="mt-1 flex flex-wrap items-center gap-3">' +
            '<span class="text-xs font-semibold tabular-nums text-sky-400">Einzahlung: ' + formatEur(item.amount) + '</span>' +
            resHtml +
            (item.note ? '<span class="text-xs text-zinc-400">' + escapeHtml(item.note) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="flex shrink-0 items-center gap-1.5">' +
          settleBtn +
          '<button type="button" data-del="' + escapeHtml(item.id) + '" class="del-entry shrink-0 rounded-lg border border-zinc-800 bg-[#0a0a0c] px-2.5 py-1.5 text-[11px] text-zinc-400 hover:border-rose-500/50 hover:text-rose-300">Löschen</button>' +
        '</div>' +
      '</div>';
    }

    var first = grp.items[0];
    var shared = sharedSplit(grp.id);
    // Bei geteilten Splits zeigt die Karte alle Personen und den ganzen Topf
    var people = shared && shared.slots.length ? sharedPeople(shared) : grp.items;
    var totalAmt = people.reduce(function (a, x) { return a + (Number(x.amount) || 0); }, 0);
    var hasRes = people.some(function (x) { return x.result !== null && x.result !== undefined; });
    var totalRes = people.reduce(function (a, x) { return a + (Number(x.result) || 0); }, 0);
    var totalDiff = totalRes - totalAmt;
    var cleanNote = String(first.note || '').replace(/\s*\(Split\)$/i, '').trim();
    var names = people.map(function (x) { return escapeHtml(x.player); }).join(' · ');

    var membersHtml = people.map(function (x) {
      var mRes = '';
      if (x.result !== null && x.result !== undefined) {
        var mDiff = Number(x.result) - Number(x.amount);
        var mCls = mDiff >= 0 ? 'text-emerald-300' : 'text-rose-300';
        mRes = '<span class="text-amber-400">' + formatEur(x.result) + '</span> <span class="' + mCls + '">(' + formatSignedEur(mDiff) + ')</span>';
      }
      return '<div class="flex items-center justify-between gap-3 text-[11px] text-zinc-400">' +
        '<span class="flex min-w-0 flex-wrap items-center gap-2 font-medium text-zinc-300">' + escapeHtml(x.player) +
          (x.code ? '<button type="button" data-copy-split="' + escapeHtml(x.code) + '" class="copy-split rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-2.5 py-1.5 text-emerald-300">Link kopieren</button>' : '') +
        '</span>' +
        '<div class="flex items-center gap-3 tabular-nums">' +
          '<span class="text-sky-400">Einzahlung: ' + formatEur(x.amount) + '</span>' +
          mRes +
        '</div>' +
      '</div>';
    }).join('');

    var isOwner = !shared || (state.currentUser && shared.owner_id === state.currentUser.id);
    var isSplitSports =
      (shared && shared.odds !== null) ||
      isSportsbookLocation(first.location) ||
      /\b(Einzelwette|Kombiwette|Cashout)\b/i.test(cleanNote) ||
      /@\s*\d+(?:[.,]\d+)?/.test(cleanNote);
    var splitSettleBtn = '';
    if (isSplitSports) {
      var bet = betInfo(grp.id);
      var splitHasResult = bet.result !== null;
      var splitMaxWin = getEntryPotentialWin(bet);
      var splitValidCashout = splitHasResult &&
        bet.result > 0 &&
        (splitMaxWin === null || bet.result < splitMaxWin);
      var splitIsCashout = splitValidCashout && /\bCashout\b/i.test(String(first.note || ''));
      var splitLabel = 'Wette auswerten';
      var splitCls = 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20';

      if (splitHasResult) {
        if (splitIsCashout) {
          splitLabel = 'Cashout';
          splitCls = 'border-zinc-600/60 bg-zinc-800/80 text-zinc-300 hover:bg-zinc-700/80';
        } else if (bet.result > bet.amount) {
          splitLabel = 'Wette gewonnen';
          splitCls = 'border-amber-400/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25';
        } else {
          splitLabel = 'Wette verloren';
          splitCls = 'border-rose-500/45 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25';
        }
      }

      // Auswerten darf nur der Ersteller, alle anderen sehen den Stand
      splitSettleBtn = isOwner
        ? '<button type="button" data-settle-group="' + escapeHtml(grp.id) + '" class="settle-split-bet shrink-0 rounded-lg border ' + splitCls + ' px-2.5 py-1.5 text-[11px] font-medium">' + escapeHtml(splitLabel) + '</button>'
        : '<span class="shrink-0 rounded-lg border ' + splitCls + ' px-2.5 py-1.5 text-[11px] font-medium">' + escapeHtml(splitHasResult ? splitLabel : 'Wette offen') + '</span>';
    }

    return '<div style="animation-delay:' + delay + 'ms" class="feed-item-anim space-y-2.5 rounded-2xl border border-zinc-800 bg-[#111115]/95 p-3.5 backdrop-blur-sm">' +
      '<div class="flex items-start justify-between gap-3">' +
        '<div class="min-w-0">' +
          '<div class="flex flex-wrap items-center gap-2">' +
            '<span class="rounded-md border border-zinc-800 bg-[#0a0a0c] px-2 py-0.5 text-[10px] text-zinc-400">Split</span>' +
            '<span class="text-sm font-semibold text-zinc-100">' + names + '</span>' +
            '<span class="rounded-md border border-zinc-800 bg-[#0a0a0c] px-2 py-0.5 text-[10px] text-zinc-400">' + escapeHtml(first.location) + '</span>' +
            '<span class="text-[11px] text-zinc-500">' + formatDateTime(first.timestamp) + '</span>' +
            (shared ? greenTag('Neues Feature') : '') +
          '</div>' +
          '<div class="mt-1 flex flex-wrap items-center gap-3">' +
            '<span class="text-xs font-semibold tabular-nums text-sky-400">Einzahlung: ' + formatEur(totalAmt) + '</span>' +
            (hasRes ? '<span class="text-xs font-semibold tabular-nums text-amber-400">Auszahlung: ' + formatEur(totalRes) + '</span><span class="text-xs font-semibold tabular-nums ' + (totalDiff >= 0 ? 'text-emerald-300' : 'text-rose-300') + '">(' + formatSignedEur(totalDiff) + ')</span>' : '') +
            (cleanNote && cleanNote.toLowerCase() !== 'split' ? '<span class="text-xs text-zinc-400">' + escapeHtml(cleanNote) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="flex shrink-0 items-center gap-1.5">' +
          splitSettleBtn +
          '<button type="button" data-del-group="' + escapeHtml(grp.id) + '" class="del-group shrink-0 rounded-lg border border-zinc-800 bg-[#0a0a0c] px-2.5 py-1.5 text-[11px] text-zinc-400 hover:border-rose-500/50 hover:text-rose-300">Löschen</button>' +
        '</div>' +
      '</div>' +
      '<div class="space-y-1 border-t border-zinc-800/80 pt-2">' + membersHtml + '</div>' +
    '</div>';
  }).join('');
}

function getEntryPotentialWin(item) {
  if (!item) return null;
  var oddsMatch = String(item.note || '').match(/@[\s\r\n]*(\d+(?:[.,]\d+)?)/);
  var parsedOdds = oddsMatch ? parseFloat(oddsMatch[1].replace(',', '.')) : NaN;
  var stake = Number(item.amount) || 0;
  if (isNaN(parsedOdds) || parsedOdds < 1.01 || stake <= 0) return null;
  return roundCents(stake * parsedOdds);
}

var settleBetId = null;
var settleSplitGroupId = null;
var settleBetModal = document.getElementById('settleBetModal');
var settleBetForm = document.getElementById('settleBetForm');
var settleBetAmount = document.getElementById('settleBetAmount');
var settleBetMeta = document.getElementById('settleBetMeta');

function closeSettleBetModal() {
  if (!settleBetModal) return;
  settleBetModal.classList.add('hidden');
  settleBetModal.classList.remove('flex');
  settleBetId = null;
  settleSplitGroupId = null;
}

if (document.getElementById('cancelSettleBetBtn')) {
  document.getElementById('cancelSettleBetBtn').addEventListener('click', closeSettleBetModal);
}
if (settleBetModal) {
  settleBetModal.addEventListener('click', function (e) {
    if (e.target === settleBetModal) closeSettleBetModal();
  });
}
if (document.getElementById('settleBetZeroBtn')) {
  document.getElementById('settleBetZeroBtn').addEventListener('click', function () {
    if (settleBetAmount) settleBetAmount.value = '0.00';
  });
}
if (settleBetForm) {
  settleBetForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (!state.currentUser || (!settleBetId && !settleSplitGroupId)) return;
    var isSplitMode = Boolean(settleSplitGroupId);
    var grpItems = isSplitMode
      ? state.entries.filter(function (x) { return x.splitGroupId === settleSplitGroupId; })
      : [];
    var target = isSplitMode
      ? grpItems[0]
      : state.entries.find(function (x) { return x.id === settleBetId; });
    if (!target) return;
    var rawVal = settleBetAmount ? String(settleBetAmount.value || '').trim().replace(',', '.') : '';
    var val = rawVal !== '' ? parseFloat(rawVal) : NaN;

    if (rawVal === '' && settleBetAmount) {
      var phRaw = String(settleBetAmount.placeholder || '').trim().replace(',', '.');
      var phVal = parseFloat(phRaw);
      if (!isNaN(phVal) && phVal > 0) {
        val = phVal;
      }
    }

    if (isNaN(val) || val < 0) {
      showToast('Bitte gültigen Betrag eingeben', true);
      return;
    }
    var checkItem = isSplitMode ? betInfo(settleSplitGroupId) : target;
    var maxWin = getEntryPotentialWin(checkItem);

    if (maxWin !== null && roundCents(val) > maxWin) {
      showToast('Betrag darf den Gewinn-Betrag (' + formatEur(maxWin) + ') nicht überschreiten', true);
      return;
    }

    var rounded = roundCents(val);
    var cashoutCb = document.getElementById('settleBetCashout');
    var markCashout = Boolean(cashoutCb && cashoutCb.checked);

    if (markCashout) {
      if (rounded <= 0) {
        showToast('Cashout nur möglich, wenn der Betrag größer als 0,00 € ist', true);
        return;
      }
      if (maxWin !== null && rounded >= maxWin) {
        showToast('Cashout nur möglich, wenn der Betrag unter ' + formatEur(maxWin) + ' liegt', true);
        return;
      }
    }

    var baseNote = String(target.note || '').replace(/\s*·\s*Cashout\b/gi, '').trim();
    var nextNote = markCashout ? (baseNote ? baseNote + ' · Cashout' : 'Cashout') : baseNote;

    var shared = isSplitMode && sharedSplit(settleSplitGroupId);
    if (shared) {
      // Die Datenbank verteilt das Ergebnis auf alle Beteiligten
      var sRes = await sb.rpc('settle_shared_split', { p_split_id: shared.id, p_result: rounded, p_cashout: markCashout });
      if (sRes.error) { showToast(sRes.error.message, true); return; }
      await loadAllData();
    } else if (isSplitMode) {
      var totalStake = grpItems.reduce(function (a, x) { return a + (Number(x.amount) || 0); }, 0) || 1;
      var allocRes = 0;
      var splitBaseNote = String(target.note || '')
        .replace(/\s*·\s*Cashout\b/gi, '')
        .replace(/\s*\(Split\)$/i, '')
        .trim();
      var splitNextNote = markCashout
        ? (splitBaseNote ? splitBaseNote + ' · Cashout (Split)' : 'Cashout (Split)')
        : (splitBaseNote ? splitBaseNote + ' (Split)' : 'Split');

      for (var i = 0; i < grpItems.length; i++) {
        var entryRow = grpItems[i];
        var isLast = i === grpItems.length - 1;
        var partRes = isLast
          ? roundCents(rounded - allocRes)
          : roundCents(rounded * ((Number(entryRow.amount) || 0) / totalStake));
        allocRes = roundCents(allocRes + partRes);

        var gUpd = await sb.from('entries')
          .update({ result: partRes, note: splitNextNote })
          .eq('id', entryRow.id)
          .eq('user_id', state.currentUser.id);
        if (gUpd.error) {
          showToast('Fehler beim Auswerten', true);
          return;
        }
        entryRow.result = partRes;
        entryRow.note = splitNextNote;
      }
    } else {
      var upd = await sb.from('entries')
        .update({ result: rounded, note: nextNote })
        .eq('id', target.id)
        .eq('user_id', state.currentUser.id);
      if (upd.error) {
        showToast('Fehler beim Auswerten', true);
        return;
      }
      target.result = rounded;
      target.note = nextNote;
    }

    closeSettleBetModal();
    renderFeed();
    renderOverview();
    showToast('Wette ausgewertet · ' + formatEur(rounded));
  });
}

if (settleBetAmount) {
  settleBetAmount.addEventListener('input', function () {
    var checkItem = null;
    if (settleSplitGroupId) {
      checkItem = betInfo(settleSplitGroupId);
    } else if (settleBetId) {
      checkItem = state.entries.find(function (x) { return x.id === settleBetId; }) || null;
    }
    var maxWin = getEntryPotentialWin(checkItem);
    if (maxWin === null) return;
    var raw = String(settleBetAmount.value || '').trim().replace(',', '.');
    var num = parseFloat(raw);
    if (!isNaN(num) && num > maxWin) {
      settleBetAmount.value = maxWin.toFixed(2);
    }
  });
}

document.getElementById('feedList').addEventListener('click', function (e) {
  var copyBtn = e.target.closest('.copy-split');
  if (copyBtn) {
    var url = splitLink(copyBtn.getAttribute('data-copy-split'));
    var fallback = function () { window.prompt('Link kopieren:', url); };
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { showToast('Einladungslink kopiert'); }, fallback);
    else fallback();
    return;
  }
  var tripBtn = e.target.closest('.open-trip');
  if (tripBtn) {
    state.activeGroupId = tripBtn.getAttribute('data-open-trip');
    switchTab('group-detail');
    window.scrollTo(0, 0);
    return;
  }
  var settleBtn = e.target.closest('.settle-bet');
  if (settleBtn) {
    var sid = settleBtn.getAttribute('data-settle');
    var target = state.entries.find(function (x) { return x.id === sid; });
    if (!target || !settleBetModal) return;
    settleBetId = sid;
    if (settleBetMeta) {
      settleBetMeta.textContent = target.location + (target.note ? ' · ' + target.note : '') + ' · Einsatz: ' + formatEur(target.amount);
    }
    if (settleBetAmount) {
      var noteStr = String(target.note || '');
      var oddsMatch = noteStr.match(/@[\s\r\n]*(\d+(?:[.,]\d+)?)/);
      var parsedOdds = oddsMatch ? parseFloat(oddsMatch[1].replace(',', '.')) : NaN;
      var stake = Number(target.amount) || 0;
      var potentialWin = (!isNaN(parsedOdds) && parsedOdds >= 1.01 && stake > 0)
        ? roundCents(stake * parsedOdds)
        : null;

      settleBetAmount.placeholder = potentialWin !== null
        ? potentialWin.toFixed(2)
        : '0.00';
      settleBetAmount.value = (target.result !== null && target.result !== undefined)
        ? Number(target.result).toFixed(2)
        : '';
    }
    var cashoutCb = document.getElementById('settleBetCashout');
    if (cashoutCb) {
      cashoutCb.checked = /\bCashout\b/i.test(String(target.note || ''));
    }
    settleBetModal.classList.remove('hidden');
    settleBetModal.classList.add('flex');
    setTimeout(function () { if (settleBetAmount) settleBetAmount.focus(); }, 40);
    return;
  }
  var splitSettleBtn = e.target.closest('.settle-split-bet');
  if (splitSettleBtn) {
    var gid = splitSettleBtn.getAttribute('data-settle-group');
    var grpItems = state.entries.filter(function (x) { return x.splitGroupId === gid; });
    if (!grpItems.length || !settleBetModal) return;

    settleBetId = null;
    settleSplitGroupId = gid;

    var firstItem = grpItems[0];
    var info = betInfo(gid);
    var totalStake = info.amount, hasAnyRes = info.result !== null, totalResult = info.result, cleanNote = info.note;

    if (settleBetMeta) {
      settleBetMeta.textContent = 'Split · ' + firstItem.location + (cleanNote ? ' · ' + cleanNote : '') + ' · Einsatz: ' + formatEur(totalStake);
    }
    if (settleBetAmount) {
      var potWin = getEntryPotentialWin({ amount: totalStake, note: cleanNote });
      settleBetAmount.placeholder = potWin !== null ? potWin.toFixed(2) : '0.00';
      settleBetAmount.value = hasAnyRes ? totalResult.toFixed(2) : '';
    }
    var cashoutCb = document.getElementById('settleBetCashout');
    if (cashoutCb) {
      cashoutCb.checked = /\bCashout\b/i.test(String(firstItem.note || ''));
    }

    settleBetModal.classList.remove('hidden');
    settleBetModal.classList.add('flex');
    setTimeout(function () { if (settleBetAmount) settleBetAmount.focus(); }, 40);
    return;
  }
  var grpBtn = e.target.closest('.del-group');
  if (grpBtn) {
    var gid = grpBtn.getAttribute('data-del-group');
    var sharedDel = sharedSplit(gid);
    if (sharedDel && sharedDel.owner_id === state.currentUser.id) {
      openConfirm('Geteilten Split löschen?', 'Er verschwindet bei ALLEN Beteiligten, und offene Links werden ungültig.', async function () {
        var del = await sb.rpc('delete_shared_split', { p_split_id: sharedDel.id });
        if (del.error) { showToast(del.error.message, true); return; }
        await loadAllData(); showToast('Gelöscht');
      });
      return;
    }
    openConfirm('Split-Gruppe löschen?', 'Alle Einträge dieser Split-Session werden entfernt.', async function () {
      await sb.from('entries').delete().eq('split_group_id', gid).eq('user_id', state.currentUser.id);
      state.entries = state.entries.filter(function (x) { return x.splitGroupId !== gid; });
      renderFeed(); renderOverview(); showToast('Gelöscht');
    });
    return;
  }
  var btn = e.target.closest('.del-entry');
  if (!btn) return;
  var id = btn.getAttribute('data-del');
  openConfirm('Eintrag löschen?', 'Dieser Eintrag wird dauerhaft entfernt.', async function () {
    await sb.from('entries').delete().eq('id', id).eq('user_id', state.currentUser.id);
    state.entries = state.entries.filter(function (x) { return x.id !== id; });
    renderFeed(); renderOverview(); showToast('Gelöscht');
  });
});
