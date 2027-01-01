// Split-Eintrag: ein Einsatz, aufgeteilt auf mehrere Spieler

import { isSportsbookLocation, renderLocationButtons } from './entry.js';
import { getAllGames, syncLocationFilters } from './filters.js';
import { currentLang, formatEur } from './i18n.js';
import { MAX_PRIMARY_LOCATIONS, state } from './state.js';
import { sb } from './supabase.js';
import { roundCents, escapeHtml, showToast, readEntryTimestamp, setupDateField, resetDateField } from './utils.js';

const entryForm = document.getElementById('entryForm');

// loadAllData kommt aus main.js und wird beim Start übergeben
let loadAllData, renderQuickTrip;
export function initSplit(deps) {
  loadAllData = deps.loadAllData;
  renderQuickTrip = deps.renderQuickTrip;
}

// Geteilter Modus: '@f:<id>' ist ein Freund
var splitShared = false;
function isExternal(key) { return splitShared && key.indexOf('@f:') === 0; }
function splitName(key) {
  if (!isExternal(key)) return key;
  var profile = state.friendProfilesMap[key.slice(3)];
  return (profile && profile.display_name) || 'Freund';
}

function renderSharedPanel() {
  document.getElementById('splitSharedPanel').classList.toggle('hidden', !splitShared);
  if (!splitShared || !state.currentUser) return;
  var uid = state.currentUser.id;
  var friends = state.friendships.filter(function (f) { return f.status === 'accepted'; })
    .map(function (f) { return '@f:' + (f.requester_id === uid ? f.addressee_id : f.requester_id); });
  function chip(key, active, text) {
    return '<button type="button" data-shared-key="' + escapeHtml(key) + '" class="rounded-full border px-3.5 py-2 text-xs font-semibold ' + (active ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-300') + '">' + escapeHtml(text) + '</button>';
  }
  document.getElementById('splitSharedChips').innerHTML =
    friends.map(function (k) { return chip(k, splitSelectedPlayers.indexOf(k) !== -1, splitName(k)); }).join('') ||
    '<span class="text-xs text-zinc-500">Noch keine bestätigten Freunde.</span>';
}

function setSplitShared(open) {
  // Beim Schließen fallen die gewählten Freunde wieder raus
  if (!open) splitSelectedPlayers = splitSelectedPlayers.filter(function (k) { return !isExternal(k); });
  splitShared = open;
  var btn = document.getElementById('splitSharedToggle');
  // Nur der Rand, damit der Button nicht wie ein ausgewählter Spieler aussieht
  btn.classList.toggle('border-emerald-500', open);
  btn.setAttribute('aria-expanded', String(open));
}
document.getElementById('splitSharedToggle').addEventListener('click', function () {
  setSplitShared(!splitShared);
  resetSplitEqual(); renderSplitUI();
});
document.getElementById('splitSharedChips').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-shared-key]');
  if (!btn) return;
  var key = btn.getAttribute('data-shared-key');
  var idx = splitSelectedPlayers.indexOf(key);
  if (idx === -1) splitSelectedPlayers.push(key); else splitSelectedPlayers.splice(idx, 1);
  resetSplitEqual(); renderSplitUI();
});
var splitSelectedBetType = 'Einzelwette';
var splitSportsResultMode = ''; // '' | 'zero' | 'cashout' | 'win'

function clearSplitOddsError() {
  var oddsInp = document.getElementById('splitOdds');
  var oddsPill = oddsInp ? oddsInp.closest('.rounded-full') : null;
  if (oddsPill) {
    oddsPill.classList.remove('border-rose-500', 'ring-1', 'ring-rose-500/50');
    oddsPill.classList.add('border-zinc-800');
  }
}

function getSplitPotentialPayout() {
  var amt = parseFloat(document.getElementById('splitTotalAmount')?.value);
  var oddsInp = document.getElementById('splitOdds');
  var oddsVal = parseFloat(oddsInp && oddsInp.value);
  var effOdds = (!isNaN(oddsVal) && oddsVal >= 1.01) ? oddsVal : 2.00;
  if (isNaN(amt) || amt <= 0) return null;
  return roundCents(amt * effOdds);
}

function syncSplitSportsResultButtons() {
  var winBtn = document.getElementById('splitSportsWinBtn');
  var zeroBtn = document.getElementById('splitSportsZeroBtn');
  var cashoutBtn = document.getElementById('splitSportsCashoutBtn');
  var payout = getSplitPotentialPayout();
  if (winBtn) {
    winBtn.textContent = payout !== null
      ? (currentLang === 'en' ? 'Win: ' : 'Gewinn: ') + formatEur(payout)
      : (currentLang === 'en' ? 'Win: –' : 'Gewinn: –');
  }
  if (zeroBtn) zeroBtn.classList.toggle('active-red', splitSportsResultMode === 'zero');
  if (cashoutBtn) cashoutBtn.classList.toggle('active-emerald', splitSportsResultMode === 'cashout');
  if (winBtn) winBtn.classList.toggle('active-emerald', splitSportsResultMode === 'win');
}

function syncSplitNoteFieldLabel(locName) {
  var isSports = isSportsbookLocation(locName);
  var labelEl = document.querySelector('label[for="splitNote"]');
  var inputEl = document.getElementById('splitNote');
  var betWrap = document.getElementById('splitBetTypeWrap');
  var oddsWrap = document.getElementById('splitBetOddsWrap');
  var resSec = document.getElementById('splitResultSectionWrap');
  var stdRes = document.getElementById('splitStandardResultWrap');
  var sportsRes = document.getElementById('splitSportsResultButtonsWrap');
  var bottomGrid = document.getElementById('splitBottomGrid');
  var noteWrap = document.getElementById('splitNoteAutocompleteWrap');
  var resInp = document.getElementById('splitTotalResult');
  var submitBtn = document.getElementById('submitSplitBtn');

  if (bottomGrid) {
    bottomGrid.classList.toggle('md:grid-cols-2', !isSports);
    bottomGrid.classList.toggle('md:grid-cols-1', isSports);
  }
  if (noteWrap) {
    noteWrap.classList.toggle('md:col-span-2', isSports);
    noteWrap.classList.toggle('flex', isSports);
    noteWrap.classList.toggle('flex-col', isSports);
    noteWrap.classList.toggle('items-center', isSports);
    noteWrap.classList.toggle('w-full', isSports);
  }
  if (labelEl) {
    labelEl.textContent = isSports ? 'Wette' : 'Spiel';
    labelEl.classList.toggle('w-full', isSports);
    labelEl.classList.toggle('text-left', isSports);
  }
  if (inputEl) {
    inputEl.placeholder = isSports
      ? 'Optional: z.B. Champions League, Bundesliga, WM, Fußball…'
      : (currentLang === 'en' ? 'e.g. Blackjack, Book of Ra…' : 'z.B. Blackjack, Book of Ra…');
    inputEl.classList.toggle('text-center', isSports);
    inputEl.classList.toggle('max-w-xl', isSports);
    inputEl.classList.toggle('mx-auto', isSports);
  }
  if (betWrap) betWrap.classList.toggle('hidden', !isSports);
  if (oddsWrap) oddsWrap.classList.toggle('hidden', !isSports);
  if (resSec) {
    resSec.classList.toggle('hidden', isSports);
    if (isSports && resInp) {
      resInp.value = '';
      splitSportsResultMode = '';
    }
  }
  if (stdRes) stdRes.classList.toggle('hidden', isSports);
  if (sportsRes) sportsRes.classList.toggle('hidden', !isSports);
  if (isSports) syncSplitSportsResultButtons();
  if (submitBtn) submitBtn.textContent = isSports ? 'Platzieren' : 'Split speichern';
}

var splitBetTypeWrapEl = document.getElementById('splitBetTypeWrap');
if (splitBetTypeWrapEl) {
  splitBetTypeWrapEl.addEventListener('click', function (e) {
    var btn = e.target.closest('.split-bet-type-btn');
    if (!btn) return;
    splitSelectedBetType = btn.getAttribute('data-split-bet-type') || 'Einzelwette';
    splitBetTypeWrapEl.querySelectorAll('.split-bet-type-btn').forEach(function (b) {
      b.classList.toggle('active-emerald', b === btn);
    });
  });
}

var splitOddsWrapEl = document.getElementById('splitBetOddsWrap');
if (splitOddsWrapEl) {
  splitOddsWrapEl.addEventListener('click', function (e) {
    var btn = e.target.closest('.split-odds-digit-btn');
    if (!btn) return;
    var delta = parseFloat(btn.getAttribute('data-split-odds-delta'));
    var inp = document.getElementById('splitOdds');
    if (isNaN(delta) || !inp) return;
    var cur = parseFloat(inp.value);
    if (isNaN(cur)) cur = 2.00;
    inp.value = Math.max(1.01, Math.round((cur + delta) * 100) / 100).toFixed(2);
    clearSplitOddsError();
    syncSplitSportsResultButtons();
  });
}
var splitOddsClearBtn = document.getElementById('splitOddsClearBtn');
if (splitOddsClearBtn) {
  splitOddsClearBtn.addEventListener('click', function () {
    var inp = document.getElementById('splitOdds');
    if (inp) inp.value = '';
    clearSplitOddsError();
    syncSplitSportsResultButtons();
  });
}
document.addEventListener('input', function (e) {
  if (e.target && (e.target.id === 'splitOdds' || e.target.id === 'splitTotalAmount')) {
    if (e.target.id === 'splitOdds') clearSplitOddsError();
    syncSplitSportsResultButtons();
  }
});

var splitSportsZeroBtn = document.getElementById('splitSportsZeroBtn');
var splitSportsCashoutBtn = document.getElementById('splitSportsCashoutBtn');
var splitSportsWinBtn = document.getElementById('splitSportsWinBtn');
if (splitSportsZeroBtn) {
  splitSportsZeroBtn.addEventListener('click', function () {
    var resInp = document.getElementById('splitTotalResult');
    splitSportsResultMode = splitSportsResultMode === 'zero' ? '' : 'zero';
    if (resInp) resInp.value = splitSportsResultMode === 'zero' ? '0' : '';
    syncSplitSportsResultButtons();
  });
}
if (splitSportsCashoutBtn) {
  splitSportsCashoutBtn.addEventListener('click', function () {
    var resInp = document.getElementById('splitTotalResult');
    splitSportsResultMode = splitSportsResultMode === 'cashout' ? '' : 'cashout';
    if (resInp) resInp.value = '';
    syncSplitSportsResultButtons();
  });
}
if (splitSportsWinBtn) {
  splitSportsWinBtn.addEventListener('click', function () {
    var payout = getSplitPotentialPayout();
    if (payout === null) { showToast('Bitte zuerst Gesamtbetrag eingeben', true); return; }
    var resInp = document.getElementById('splitTotalResult');
    splitSportsResultMode = splitSportsResultMode === 'win' ? '' : 'win';
    if (resInp) resInp.value = splitSportsResultMode === 'win' ? String(payout.toFixed(2)) : '';
    syncSplitSportsResultButtons();
  });
}

// Split mode
var modeSingleBtn = document.getElementById('modeSingleBtn'), modeSplitBtn = document.getElementById('modeSplitBtn'), splitForm = document.getElementById('splitForm');
var splitTyped = {}; // von Hand eingetragene Anteile bleiben stehen
var splitSelectedPlayers = [], splitShares = {}, splitSelectedLocation = '', splitMoreLocationsOpen = false;
var modeTripBtns = document.getElementById('modeTripBtns'), tripQuickForm = document.getElementById('tripQuickForm');
var entryMode = 'single', openTripList = [], selectedTripId = null;

function modeKey() { return 'trackkit_entry_mode_' + (state.currentUser ? state.currentUser.id : ''); }

function setEntryMode(mode) {
  if (mode === 'trip' && !openTripList.length) mode = 'single';
  entryMode = mode;
  var isSplit = mode === 'split', isTrip = mode === 'trip';
  entryForm.classList.toggle('hidden', isSplit || isTrip); splitForm.classList.toggle('hidden', !isSplit); splitForm.classList.toggle('flex', isSplit);
  tripQuickForm.classList.toggle('hidden', !isTrip);
  modeSingleBtn.classList.toggle('active-emerald', mode === 'single'); modeSplitBtn.classList.toggle('active-emerald', isSplit);
  if (isSplit) { if (!splitSelectedLocation || state.locations.indexOf(splitSelectedLocation) === -1) splitSelectedLocation = state.primaryLocations[0] || state.locations[0] || ''; renderSplitUI(); }
  if (isTrip) selectedTripId = renderQuickTrip(selectedTripId);
  renderTripButtons();
}
// Ein Knopf je offenem Trip
function renderTripButtons() {
  modeTripBtns.innerHTML = openTripList.map(function (g) {
    var active = entryMode === 'trip' && g.id === selectedTripId;
    return '<button type="button" data-trip-mode="' + escapeHtml(g.id) + '" class="max-w-[16rem] shrink-0 truncate rounded-full border border-transparent px-4 py-1.5 text-xs font-semibold ' + (active ? 'active-emerald' : 'text-zinc-400 hover:text-zinc-200') + '">Casino Trip: ' + escapeHtml(g.name) + '</button>';
  }).join('');
}
// Nach einem Tab-Wechsel neue Spieler und Anbieter anzeigen
export function refreshSplit() { if (entryMode === 'split') setEntryMode('split'); }

// Vorschläge unter "Spiel", wie bei "Einzel"
var splitNoteInput = document.getElementById('splitNote');
var splitSuggestions = document.getElementById('splitGameSuggestionsBox');
function renderSplitSuggestions() {
  var q = (splitNoteInput.value || '').trim().toLowerCase();
  var list = getAllGames().filter(function (g) { return !q || g.toLowerCase().indexOf(q) !== -1; }).slice(0, 6);
  splitSuggestions.classList.toggle('hidden', !list.length);
  splitSuggestions.innerHTML = list.map(function (g) { return '<button type="button" data-game="' + escapeHtml(g) + '" class="block w-full px-3.5 py-2 text-left text-xs text-zinc-200 hover:bg-zinc-800/80">' + escapeHtml(g) + '</button>'; }).join('');
}
splitNoteInput.addEventListener('focus', renderSplitSuggestions);
splitNoteInput.addEventListener('input', renderSplitSuggestions);
splitSuggestions.addEventListener('click', function (e) {
  var btn = e.target.closest('[data-game]');
  if (!btn) return;
  splitNoteInput.value = btn.getAttribute('data-game');
  splitSuggestions.classList.add('hidden');
});
document.addEventListener('click', function (e) { if (!e.target.closest('#splitNoteAutocompleteWrap')) splitSuggestions.classList.add('hidden'); });

function chooseEntryMode(mode) {
  setEntryMode(mode);
  if (state.currentUser) {
    try { localStorage.setItem(modeKey(), entryMode === 'trip' ? 'trip:' + selectedTripId : entryMode); } catch (e) {}
  }
}
modeSingleBtn.addEventListener('click', function () { chooseEntryMode('single'); });
modeSplitBtn.addEventListener('click', function () { chooseEntryMode('split'); });
modeTripBtns.addEventListener('click', function (e) {
  var btn = e.target.closest('[data-trip-mode]');
  if (!btn) return;
  selectedTripId = btn.getAttribute('data-trip-mode');
  chooseEntryMode('trip');
});

// Nach dem Laden bzw. Anmelden
export function restoreEntryMode() {
  var saved = null;
  try { saved = localStorage.getItem(modeKey()); } catch (e) {}
  var trip = saved && saved.indexOf('trip:') === 0;
  if (trip) selectedTripId = saved.slice(5);
  setEntryMode(trip ? 'trip' : (saved === 'split' ? 'split' : 'single'));
}
export function resetEntryMode() { splitSelectedPlayers = []; selfPreselected = false; selectedTripId = null; syncTripMode([]); setEntryMode('single'); }
export function syncTripMode(trips) {
  openTripList = trips;
  if (entryMode === 'trip' && !trips.length) { setEntryMode('single'); return; }
  if (entryMode === 'trip') selectedTripId = renderQuickTrip(selectedTripId);
  renderTripButtons();
}
function resetSplitEqual() { splitTyped = {}; splitShares = {}; if (!splitSelectedPlayers.length) return; var eq = 100 / splitSelectedPlayers.length; splitSelectedPlayers.forEach(function (p) { splitShares[p] = eq; }); }
var selfPreselected = false;

// Nur zählen, was auch sichtbar ist, und den eigenen Spieler einmal vorauswählen
function tidySplitSelection() {
  var before = splitSelectedPlayers.join('|');
  var uid = state.currentUser ? state.currentUser.id : '';
  splitSelectedPlayers = splitSelectedPlayers.filter(function (k) {
    if (!isExternal(k)) return state.players.indexOf(k) !== -1;
    return state.friendships.some(function (f) { return f.status === 'accepted' && (f.requester_id === uid ? f.addressee_id : f.requester_id) === k.slice(3); });
  });
  var me = state.myProfile && state.myProfile.display_name;
  if (!selfPreselected && me && state.players.indexOf(me) !== -1) {
    selfPreselected = true;
    if (splitSelectedPlayers.indexOf(me) === -1) splitSelectedPlayers.unshift(me);
  }
  if (splitSelectedPlayers.join('|') !== before) resetSplitEqual();
}

function renderSplitUI() {
  tidySplitSelection();
  syncSplitNoteFieldLabel(splitSelectedLocation);
  var count = Math.max(2, splitSelectedPlayers.length), base = count * 25;
  document.getElementById('splitTotalAmount').placeholder = base;
  document.querySelectorAll('.split-quick-amt').forEach(function (btn, idx) { var v = base * (idx + 1); btn.setAttribute('data-split-preset', String(v)); btn.textContent = v + ' €'; });
  renderSharedPanel();
  // Hinweise, solange noch nichts angelegt ist
  document.getElementById('splitNoPlayersHint').classList.toggle('hidden', state.players.length > 0);
  document.getElementById('splitNoLocationsHint').classList.toggle('hidden', state.locations.length > 0);
  document.getElementById('splitPlayerCountBadge').textContent = splitSelectedPlayers.length + ' gewählt';
  document.getElementById('splitPlayerChips').innerHTML = state.players.map(function (p) { return '<button type="button" data-split-player="' + escapeHtml(p) + '" class="split-p-chip rounded-full border px-3.5 py-2 text-xs font-semibold ' + (splitSelectedPlayers.indexOf(p) !== -1 ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-300') + '">' + escapeHtml(p) + '</button>'; }).join('');
  renderSplitLocations();
  renderSplitSliders();
}
// Anbieter-Auswahl, aufgebaut wie bei "Einzel"
var splitInlineLocOpen = false;
function renderSplitLocations() {
  var el = function (id) { return document.getElementById(id); };
  var prims = state.primaryLocations.filter(function (l) { return state.locations.indexOf(l) !== -1; }).slice(0, MAX_PRIMARY_LOCATIONS);
  var extras = state.locations.filter(function (l) { return prims.indexOf(l) === -1; });
  function chip(l, cls, idle) {
    return '<button type="button" data-split-loc="' + escapeHtml(l) + '" class="split-loc-chip ' + cls + ' ' + (l === splitSelectedLocation ? 'active-emerald' : idle) + '">' + escapeHtml(l) + '</button>';
  }
  var primaryEl = el('splitPrimaryLocationChips');
  var cols = prims.length === 2 ? 'grid-cols-2' : (prims.length >= 3 ? 'grid-cols-3' : 'grid-cols-1');
  primaryEl.className = prims.length ? 'grid gap-2.5 ' + cols + ' md:flex md:flex-wrap md:justify-center md:gap-2' : 'hidden';
  primaryEl.innerHTML = prims.map(function (l) { return chip(l, 'truncate rounded-xl border px-2 py-3 text-center text-sm font-semibold md:px-5 md:py-2 md:text-xs', 'border-zinc-800 bg-[#0a0a0c] text-zinc-200 hover:border-zinc-600'); }).join('');
  el('splitSecondaryLocationChips').innerHTML = extras.map(function (l) { return chip(l, 'rounded-xl border px-3 py-1.5 text-xs font-medium', 'border-zinc-800 bg-[#0a0a0c] text-zinc-300 hover:border-zinc-600'); }).join('') +
    '<button type="button" id="splitOpenInlineLocBtn" class="rounded-xl border border-dashed border-zinc-700 bg-[#0a0a0c] px-3 py-1.5 text-xs font-medium text-zinc-400 hover:border-emerald-500 hover:text-emerald-300">+ Anbieter</button>';
  el('splitToggleMoreLocationsBtn').classList.toggle('hidden', !prims.length);
  el('splitToggleMoreLocationsLabel').textContent = splitMoreLocationsOpen ? 'Weniger' : 'Mehr';
  el('splitToggleMoreLocationsChevron').style.transform = splitMoreLocationsOpen ? 'rotate(180deg)' : '';
  el('splitSecondaryLocationsBox').classList.toggle('hidden', !state.locations.length || (prims.length > 0 && !splitMoreLocationsOpen));
  el('splitInlineLocBox').classList.toggle('hidden', !splitInlineLocOpen);
}

async function saveSplitInlineLocation() {
  var input = document.getElementById('splitInlineLocInput');
  var val = (input.value || '').trim();
  if (!val || !state.currentUser) return;
  if (state.locations.indexOf(val) === -1) {
    var res = await sb.from('locations').insert({ user_id: state.currentUser.id, name: val, is_primary: false });
    if (res.error) { showToast('Fehler beim Speichern', true); return; }
    state.locations.push(val);
  }
  splitSelectedLocation = val; input.value = ''; splitInlineLocOpen = false;
  renderSplitUI(); renderLocationButtons(); syncLocationFilters(); showToast('Anbieter hinzugefügt');
}
document.getElementById('splitInlineLocSaveBtn').addEventListener('click', saveSplitInlineLocation);
// Enter speichert nur den Anbieter, nicht gleich den Split
document.getElementById('splitInlineLocInput').addEventListener('keydown', function (e) {
  if (e.key === 'Enter') { e.preventDefault(); saveSplitInlineLocation(); }
});
document.getElementById('splitSecondaryLocationChips').addEventListener('click', function (e) {
  if (!e.target.closest('#splitOpenInlineLocBtn')) return;
  splitInlineLocOpen = !splitInlineLocOpen;
  renderSplitLocations();
  if (splitInlineLocOpen) document.getElementById('splitInlineLocInput').focus();
});

// Verteilt eine ganze Zahl (Cent oder Prozent) nach Anteilen, die Summe stimmt immer genau
function allocate(units, weights) {
  var sum = weights.reduce(function (a, w) { return a + w; }, 0) || 1;
  var exact = weights.map(function (w) { return (units * w) / sum; });
  var parts = exact.map(function (v) { return Math.floor(v + 1e-7); });
  var rest = units - parts.reduce(function (a, v) { return a + v; }, 0);
  exact.map(function (v, i) { return { i: i, frac: v - parts[i] }; })
    .sort(function (a, b) { return b.frac - a.frac || a.i - b.i; })
    .slice(0, rest)
    .forEach(function (x) { parts[x.i] += 1; });
  return parts;
}

function splitWeights() {
  return splitSelectedPlayers.map(function (p) { return splitShares[p] || 0; });
}

function splitAmounts(total) {
  return allocate(Math.round(total * 100), splitWeights()).map(function (cents) { return cents / 100; });
}

// Anteile der anderen beim Beginn des Ziehens, damit ihr Verhältnis erhalten bleibt
var dragStart = null;

function moveShare(player, value) {
  if (!dragStart || dragStart.player !== player) dragStart = { player: player, shares: Object.assign({}, splitShares) };
  var others = splitSelectedPlayers.filter(function (p) { return p !== player; });
  var before = others.reduce(function (a, p) { return a + (dragStart.shares[p] || 0); }, 0);
  splitShares[player] = value;
  others.forEach(function (p) {
    var ratio = before > 0 ? (dragStart.shares[p] || 0) / before : 1 / others.length;
    splitShares[p] = (100 - value) * ratio;
  });
}

// Eingetippter Anteil: frühere Eingaben bleiben, die übrigen Spieler füllen den Rest
function typeShare(player, value) {
  value = Math.max(0, Math.min(100, value));
  var others = splitSelectedPlayers.filter(function (p) { return p !== player; });
  if (!others.length) return;
  function spread(list, rest) {
    var before = list.reduce(function (a, p) { return a + (splitShares[p] || 0); }, 0);
    list.forEach(function (p) { splitShares[p] = before > 0 ? (rest * (splitShares[p] || 0)) / before : rest / list.length; });
  }
  var fixed = others.filter(function (p) { return splitTyped[p]; });
  var free = others.filter(function (p) { return !splitTyped[p]; });
  var fixedSum = fixed.reduce(function (a, p) { return a + (splitShares[p] || 0); }, 0);
  splitShares[player] = value;
  if (free.length && value + fixedSum <= 100 + 1e-9) spread(free, Math.max(0, 100 - value - fixedSum));
  else { spread(free, 0); spread(fixed.length ? fixed : free, 100 - value); }
  splitTyped[player] = true;
}

// Der Regler rastet auf glatten Beträgen ein
function snapShare(value, total) {
  if (value >= 99.95) return 100;
  if (!(total > 0)) return Math.round(value);
  var step = total >= 20 ? 1 : 0.1;
  return Math.min(100, (Math.round((total * value) / 100 / step) * step / total) * 100);
}

// Liest "1.234,50 €", "33.5" oder "40 %"
function parseTyped(text) {
  var clean = String(text).replace(/[^0-9.,]/g, '');
  var decimal = clean.match(/[.,](\d{0,2})$/);
  var whole = (decimal ? clean.slice(0, decimal.index) : clean).replace(/[.,]/g, '');
  if (!whole && !(decimal && decimal[1])) return NaN;
  return Number((whole || '0') + '.' + ((decimal && decimal[1]) || '0'));
}

function valueInput(i, kind, width) {
  return '<input type="text" inputmode="decimal" autocomplete="off" data-sp-' + kind + '="' + i + '" aria-label="' + (kind === 'amount' ? 'Betrag ' : 'Prozent ') + escapeHtml(splitName(splitSelectedPlayers[i])) + '"' +
    (splitSelectedPlayers.length < 2 ? ' disabled' : '') + ' class="' + width + ' border-0 border-b border-dashed border-zinc-700 bg-transparent px-0 py-0.5 text-center text-xs font-semibold tabular-nums text-emerald-300 outline-none focus:border-emerald-500" />';
}

function valueInputs(i) {
  return '<span class="inline-flex items-center gap-2">' + valueInput(i, 'amount', 'w-20') + valueInput(i, 'percent', 'w-11') + '</span>';
}

// Nur Texte und die anderen Regler ändern, nichts neu aufbauen
function updateSplitDisplay(activeSlider) {
  var box = document.getElementById('splitSlidersContainer');
  var total = parseFloat(document.getElementById('splitTotalAmount').value) || 0;
  var amounts = splitAmounts(total), percents = allocate(100, splitWeights());
  box.querySelectorAll('[data-sp-amount]').forEach(function (el) { el.value = formatEur(amounts[Number(el.getAttribute('data-sp-amount'))]); });
  box.querySelectorAll('[data-sp-percent]').forEach(function (el) { el.value = percents[Number(el.getAttribute('data-sp-percent'))] + ' %'; });
  box.querySelectorAll('[data-sp-slider]').forEach(function (inp) {
    if (inp !== activeSlider) inp.value = splitShares[splitSelectedPlayers[Number(inp.getAttribute('data-sp-slider'))]] || 0;
  });
}

function sliderHtml(i, disabled) {
  return '<input type="range" data-sp-slider="' + i + '" min="0" max="100" step="any" aria-label="Anteil ' + escapeHtml(splitName(splitSelectedPlayers[i])) + '"' + (disabled ? ' disabled' : '') + ' class="split-slider w-full accent-emerald-500 cursor-pointer" />';
}

export function renderSplitSliders() {
  var box = document.getElementById('splitSlidersContainer'), count = splitSelectedPlayers.length;
  dragStart = null;
  if (!count) { box.innerHTML = '<div class="text-center text-xs text-zinc-500">Bitte oben mindestens 2 Spieler auswählen.</div>'; return; }
  function name(i) { return escapeHtml(splitName(splitSelectedPlayers[i])); }
  if (count === 2) {
    box.innerHTML = '<div class="flex justify-between gap-3 text-xs font-semibold"><div class="min-w-0 space-y-1"><div class="truncate text-emerald-300">' + name(0) + '</div>' + valueInputs(0) + '</div><div class="min-w-0 space-y-1 text-right"><div class="truncate text-zinc-200">' + name(1) + '</div>' + valueInputs(1) + '</div></div>' + sliderHtml(0);
  } else {
    box.innerHTML = splitSelectedPlayers.map(function (p, i) {
      return '<div class="space-y-1"><div class="flex items-center justify-between gap-2 text-xs"><span class="min-w-0 truncate font-medium text-zinc-200">' + name(i) + '</span>' + valueInputs(i) + '</div>' + sliderHtml(i, count === 1) + '</div>';
    }).join('') + (count === 1 ? '<div class="text-center text-xs text-zinc-500">Wähle mindestens noch einen Spieler.</div>' : '');
  }
  updateSplitDisplay(null);
}

var slidersBox = document.getElementById('splitSlidersContainer');
slidersBox.addEventListener('input', function (e) {
  var slider = e.target.closest('[data-sp-slider]');
  if (!slider) return;
  splitTyped = {}; // wer zieht, verteilt neu
  var total = parseFloat(document.getElementById('splitTotalAmount').value) || 0;
  moveShare(splitSelectedPlayers[Number(slider.getAttribute('data-sp-slider'))], snapShare(Number(slider.value), total));
  updateSplitDisplay(slider);
});
// Loslassen: Beim nächsten Ziehen gilt das neue Verhältnis
slidersBox.addEventListener('change', function (e) {
  dragStart = null;
  var field = e.target.closest('[data-sp-amount], [data-sp-percent]');
  if (!field) return;
  var isAmount = field.hasAttribute('data-sp-amount');
  var player = splitSelectedPlayers[Number(field.getAttribute(isAmount ? 'data-sp-amount' : 'data-sp-percent'))];
  var total = parseFloat(document.getElementById('splitTotalAmount').value) || 0;
  var value = parseTyped(field.value);
  if (isAmount && !(total > 0)) showToast('Bitte zuerst Gesamtbetrag eingeben', true);
  else if (!isNaN(value)) {
    if (isAmount && value > total) showToast('Mehr als der Gesamtbetrag geht nicht', true);
    typeShare(player, isAmount ? (value / total) * 100 : value);
  }
  updateSplitDisplay(null);
});
// Antippen markiert alles, zum direkten Überschreiben
slidersBox.addEventListener('focusin', function (e) {
  var field = e.target.closest('[data-sp-amount], [data-sp-percent]');
  if (field) setTimeout(function () { field.select(); }, 0);
});
// Enter übernimmt nur die Zahl und speichert nicht gleich den Split
slidersBox.addEventListener('keydown', function (e) {
  if (e.key === 'Enter' && e.target.matches('input')) { e.preventDefault(); e.target.blur(); }
});
document.getElementById('splitPlayerChips').addEventListener('click', function (e) { var btn = e.target.closest('.split-p-chip'); if (!btn) return; var p = btn.getAttribute('data-split-player'), idx = splitSelectedPlayers.indexOf(p); if (idx === -1) splitSelectedPlayers.push(p); else splitSelectedPlayers.splice(idx, 1); resetSplitEqual(); renderSplitUI(); });
function onSplitLoc(e) { var btn = e.target.closest('.split-loc-chip'); if (btn) { splitSelectedLocation = btn.getAttribute('data-split-loc'); renderSplitUI(); } }
document.getElementById('splitPrimaryLocationChips').addEventListener('click', onSplitLoc);
document.getElementById('splitSecondaryLocationChips').addEventListener('click', onSplitLoc);
document.getElementById('splitToggleMoreLocationsBtn').addEventListener('click', function () { splitMoreLocationsOpen = !splitMoreLocationsOpen; renderSplitUI(); });
document.querySelectorAll('.split-quick-amt').forEach(function (btn) { btn.addEventListener('click', function () { document.getElementById('splitTotalAmount').value = btn.getAttribute('data-split-preset'); renderSplitSliders(); }); });
document.getElementById('splitTotalAmount').addEventListener('input', renderSplitSliders);
document.getElementById('splitResetEqualBtn').addEventListener('click', function () { resetSplitEqual(); renderSplitSliders(); });
document.getElementById('splitResultZeroBtn').addEventListener('click', function () { var inp = document.getElementById('splitTotalResult'); inp.value = inp.value.trim() === '0' ? '' : '0'; document.getElementById('splitResultZeroBtn').classList.toggle('active-red', inp.value.trim() === '0'); });
splitForm.addEventListener('submit', async function (e) {
  e.preventDefault();
  if (!state.currentUser || splitSelectedPlayers.length < 2 || !splitSelectedLocation) { showToast('Bitte Spieler & Anbieter wählen', true); return; }
  var totalAmt = parseFloat(document.getElementById('splitTotalAmount').value);
  if (isNaN(totalAmt) || totalAmt <= 0) { showToast('Bitte Gesamtbetrag eingeben', true); return; }
  var isSplitSports = isSportsbookLocation(splitSelectedLocation);
  var splitOddsInp = document.getElementById('splitOdds');
  var splitOddsVal = parseFloat(splitOddsInp && splitOddsInp.value);
  var hasSplitOdds = isSplitSports && !isNaN(splitOddsVal) && splitOddsVal >= 1.01;
  var splitOddsPill = splitOddsInp ? splitOddsInp.closest('.rounded-full') : null;

  if (isSplitSports && !hasSplitOdds) {
    showToast('Bitte Quote angeben (mind. 1.01)', true);
    if (splitOddsPill) splitOddsPill.classList.add('border-rose-500', 'ring-1', 'ring-rose-500/50');
    return;
  }
  clearSplitOddsError();

  var rawRes = document.getElementById('splitTotalResult').value.trim(), totalRes = rawRes === '' ? null : parseFloat(rawRes);
  if (!isSplitSports && (totalRes === null || isNaN(totalRes) || totalRes < 0)) {
    showToast('Endbetrag fehlt – bei Totalverlust bitte 0 eintragen', true);
    document.getElementById('splitTotalResult').focus();
    return;
  }
  var noteBase = (document.getElementById('splitNote').value || '').trim();
  var oddsSuffix = hasSplitOdds ? ' @ ' + splitOddsVal.toFixed(2) : '';
  var sportsNote = noteBase ? splitSelectedBetType + ' · ' + noteBase + oddsSuffix : splitSelectedBetType + oddsSuffix;
  var sportsOrGameNote = isSplitSports ? sportsNote : noteBase;
  var note = isSplitSports
    ? sportsNote + ' (Split)'
    : (noteBase ? noteBase + ' (Split)' : 'Split');
  var ts = readEntryTimestamp('splitDate');
  if (!ts) { showToast('Das Datum darf nicht in der Zukunft liegen', true); return; }
  var splitGroupId = 'sp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6);
  // Dieselbe Rechnung wie in der Anzeige
  var amounts = splitAmounts(totalAmt), results = totalRes !== null ? splitAmounts(totalRes) : null;
  var rows = splitSelectedPlayers.map(function (p, i) {
    return { user_id: state.currentUser.id, split_group_id: splitGroupId, player_name: p, type: 'deposit', amount: amounts[i], location_name: splitSelectedLocation, note: note, result: results ? results[i] : null, timestamp: ts };
  });
  if (splitSelectedPlayers.some(isExternal)) {
    if (splitSelectedPlayers.every(isExternal)) { showToast('Wähle auch einen eigenen Spieler', true); return; }
    var submitBtn = document.getElementById('submitSplitBtn');
    submitBtn.disabled = true;
    try {
      var shared = await sb.rpc('create_shared_split', {
        p_location: splitSelectedLocation, p_note: sportsOrGameNote, p_odds: hasSplitOdds ? Math.round(splitOddsVal * 100) / 100 : null,
        p_total_result: totalRes, p_timestamp: ts,
        p_slots: splitSelectedPlayers.map(function (k, i) {
          if (!isExternal(k)) return { type: 'local', name: k, amount: amounts[i] };
          return { type: 'friend', user_id: k.slice(3), amount: amounts[i] };
        })
      });
      if (shared.error) { console.error(shared.error); showToast(shared.error.message, true); return; }
      resetSplitForm();
      await loadAllData();
      showToast('Geteilter Split gespeichert');
    } finally {
      submitBtn.disabled = false;
    }
    return;
  }
  var res = await sb.from('entries').insert(rows).select();
  if (res.error) { showToast('Fehler beim Speichern', true); return; }
  (res.data || []).forEach(function (row) { state.entries.unshift({ id: row.id, userId: row.user_id, splitGroupId: row.split_group_id, player: row.player_name, type: row.type, amount: Number(row.amount), location: row.location_name, note: row.note || '', result: row.result !== null ? Number(row.result) : null, timestamp: row.timestamp }); });
  // Nachgetragene Einträge an die richtige Stelle sortieren
  state.entries.sort(function (a, b) { return new Date(b.timestamp) - new Date(a.timestamp); });
  resetSplitForm(); showToast('Split gespeichert');
});

function resetSplitForm() {
  resetDateField('splitDate');
  ['splitTotalAmount', 'splitTotalResult', 'splitNote', 'splitOdds'].forEach(function (id) { document.getElementById(id).value = ''; });
  splitSportsResultMode = '';
  // Freunde gelten nur für diesen einen Split
  setSplitShared(false);
  selfPreselected = false;
  resetSplitEqual(); renderSplitUI(); syncSplitSportsResultButtons();
}

setupDateField('splitDate');
