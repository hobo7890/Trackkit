// Split-Eintrag: ein Einsatz, aufgeteilt auf mehrere Spieler

import { isSportsbookLocation } from './entry.js';
import { currentLang, formatEur } from './i18n.js';
import { MAX_PRIMARY_LOCATIONS, state } from './state.js';
import { sb } from './supabase.js';
import { roundCents, escapeHtml, showToast, readEntryTimestamp, setupDateField, resetDateField } from './utils.js';

const entryForm = document.getElementById('entryForm');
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
    if (payout === null) { showToast('Bitte zuerst Gesamtbetrag eingeben'); return; }
    var resInp = document.getElementById('splitTotalResult');
    splitSportsResultMode = splitSportsResultMode === 'win' ? '' : 'win';
    if (resInp) resInp.value = splitSportsResultMode === 'win' ? String(payout.toFixed(2)) : '';
    syncSplitSportsResultButtons();
  });
}

// Split mode
var modeSingleBtn = document.getElementById('modeSingleBtn'), modeSplitBtn = document.getElementById('modeSplitBtn'), splitForm = document.getElementById('splitForm');
var splitSelectedPlayers = [], splitShares = {}, splitSelectedLocation = '', splitMoreLocationsOpen = false;
function setEntryMode(mode) {
  var isSplit = mode === 'split';
  entryForm.classList.toggle('hidden', isSplit); splitForm.classList.toggle('hidden', !isSplit); splitForm.classList.toggle('flex', isSplit);
  modeSingleBtn.classList.toggle('active-emerald', !isSplit); modeSplitBtn.classList.toggle('active-emerald', isSplit);
  if (isSplit) { if (!splitSelectedLocation || state.locations.indexOf(splitSelectedLocation) === -1) splitSelectedLocation = state.primaryLocations[0] || state.locations[0] || ''; renderSplitUI(); }
}
modeSingleBtn.addEventListener('click', function () { setEntryMode('single'); });
modeSplitBtn.addEventListener('click', function () { setEntryMode('split'); });
function resetSplitEqual() { splitShares = {}; if (!splitSelectedPlayers.length) return; var eq = 100 / splitSelectedPlayers.length; splitSelectedPlayers.forEach(function (p) { splitShares[p] = eq; }); }
function renderSplitUI() {
  syncSplitNoteFieldLabel(splitSelectedLocation);
  var count = Math.max(2, splitSelectedPlayers.length), base = count * 25;
  document.getElementById('splitTotalAmount').placeholder = base;
  document.querySelectorAll('.split-quick-amt').forEach(function (btn, idx) { var v = base * (idx + 1); btn.setAttribute('data-split-preset', String(v)); btn.textContent = v + ' €'; });
  document.getElementById('splitPlayerCountBadge').textContent = splitSelectedPlayers.length + ' gewählt';
  document.getElementById('splitPlayerChips').innerHTML = state.players.map(function (p) { return '<button type="button" data-split-player="' + escapeHtml(p) + '" class="split-p-chip rounded-full border px-3.5 py-2 text-xs font-semibold ' + (splitSelectedPlayers.indexOf(p) !== -1 ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-300') + '">' + escapeHtml(p) + '</button>'; }).join('');
  var prims = state.primaryLocations.filter(function (l) { return state.locations.indexOf(l) !== -1; }).slice(0, MAX_PRIMARY_LOCATIONS);
  var extras = state.locations.filter(function (l) { return prims.indexOf(l) === -1; });
  document.getElementById('splitPrimaryLocationChips').innerHTML = prims.map(function (l) { return '<button type="button" data-split-loc="' + escapeHtml(l) + '" class="split-loc-chip rounded-full border px-4 py-2 text-xs font-semibold ' + (l === splitSelectedLocation ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-300') + '">' + escapeHtml(l) + '</button>'; }).join('');
  document.getElementById('splitSecondaryLocationChips').innerHTML = extras.map(function (l) { return '<button type="button" data-split-loc="' + escapeHtml(l) + '" class="split-loc-chip rounded-full border px-3.5 py-1.5 text-xs font-medium ' + (l === splitSelectedLocation ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-300') + '">' + escapeHtml(l) + '</button>'; }).join('');
  document.getElementById('splitToggleMoreLocationsBtn').classList.toggle('hidden', extras.length === 0 || prims.length === 0);
  document.getElementById('splitSecondaryLocationsBox').classList.toggle('hidden', !(extras.length > 0 && (prims.length === 0 || splitMoreLocationsOpen)));
  renderSplitSliders();
}
export function renderSplitSliders() {
  var total = parseFloat(document.getElementById('splitTotalAmount').value) || 0, box = document.getElementById('splitSlidersContainer');
  if (splitSelectedPlayers.length < 2) { box.innerHTML = '<div class="text-center text-xs text-zinc-500">Bitte oben mindestens 2 Spieler auswählen.</div>'; return; }
  if (splitSelectedPlayers.length === 2) {
    var p1 = splitSelectedPlayers[0], p2 = splitSelectedPlayers[1], pct1 = Math.round(splitShares[p1] !== undefined ? splitShares[p1] : 50), pct2 = 100 - pct1;
    var amt1 = roundCents((total * pct1) / 100), amt2 = roundCents(total - amt1);
    box.innerHTML = '<div class="flex items-center justify-between text-xs font-semibold"><span class="text-emerald-300">' + escapeHtml(p1) + ': ' + formatEur(amt1) + ' (' + pct1 + '%)</span><span class="text-zinc-200">' + escapeHtml(p2) + ': ' + formatEur(amt2) + ' (' + pct2 + '%)</span></div><input type="range" id="splitTwoSlider" min="0" max="100" step="1" value="' + pct1 + '" class="w-full accent-emerald-500 cursor-pointer" />';
    document.getElementById('splitTwoSlider').addEventListener('input', function (e) { var v = Number(e.target.value); splitShares[p1] = v; splitShares[p2] = 100 - v; renderSplitSliders(); });
    return;
  }
  var sum = splitSelectedPlayers.reduce(function (a, p) { return a + (splitShares[p] || 0); }, 0) || 1, alloc = 0;
  box.innerHTML = splitSelectedPlayers.map(function (p, i) {
    var norm = ((splitShares[p] || 0) / sum) * 100, amt = i === splitSelectedPlayers.length - 1 ? roundCents(total - alloc) : roundCents((total * norm) / 100);
    alloc = roundCents(alloc + amt);
    return '<div class="space-y-1"><div class="flex justify-between text-xs"><span class="font-medium text-zinc-200">' + escapeHtml(p) + '</span><span class="tabular-nums text-emerald-300">' + formatEur(amt) + ' (' + norm.toFixed(0) + '%)</span></div><input type="range" data-sp-slider="' + escapeHtml(p) + '" min="0" max="100" step="1" value="' + Math.round(splitShares[p] || 0) + '" class="split-multi-slider w-full accent-emerald-500 cursor-pointer" /></div>';
  }).join('');
  box.querySelectorAll('.split-multi-slider').forEach(function (inp) { inp.addEventListener('input', function (e) { splitShares[e.target.getAttribute('data-sp-slider')] = Number(e.target.value); renderSplitSliders(); }); });
}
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
  if (!state.currentUser || splitSelectedPlayers.length < 2 || !splitSelectedLocation) { showToast('Bitte Spieler & Anbieter wählen'); return; }
  var totalAmt = parseFloat(document.getElementById('splitTotalAmount').value);
  if (isNaN(totalAmt) || totalAmt <= 0) { showToast('Bitte Gesamtbetrag eingeben'); return; }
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
  var note = isSplitSports
    ? sportsNote + ' (Split)'
    : (noteBase ? noteBase + ' (Split)' : 'Split');
  var ts = readEntryTimestamp('splitDate');
  if (!ts) { showToast('Das Datum darf nicht in der Zukunft liegen', true); return; }
  var sum = splitSelectedPlayers.reduce(function (a, p) { return a + (splitShares[p] || 0); }, 0) || 1;
  var splitGroupId = 'sp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), allocAmt = 0, allocRes = 0;
  var rows = splitSelectedPlayers.map(function (p, i) {
    var isLast = i === splitSelectedPlayers.length - 1, ratio = (splitShares[p] || 0) / sum;
    var pAmt = isLast ? roundCents(totalAmt - allocAmt) : roundCents(totalAmt * ratio); allocAmt = roundCents(allocAmt + pAmt);
    var pRes = totalRes !== null ? (isLast ? roundCents(totalRes - allocRes) : roundCents(totalRes * ratio)) : null; if (pRes !== null) allocRes = roundCents(allocRes + pRes);
    return { user_id: state.currentUser.id, split_group_id: splitGroupId, player_name: p, type: 'deposit', amount: pAmt, location_name: splitSelectedLocation, note: note, result: pRes, timestamp: ts };
  });
  var res = await sb.from('entries').insert(rows).select();
  if (res.error) { showToast('Fehler beim Speichern'); return; }
  (res.data || []).forEach(function (row) { state.entries.unshift({ id: row.id, userId: row.user_id, splitGroupId: row.split_group_id, player: row.player_name, type: row.type, amount: Number(row.amount), location: row.location_name, note: row.note || '', result: row.result !== null ? Number(row.result) : null, timestamp: row.timestamp }); });
  // Nachgetragene Einträge an die richtige Stelle sortieren
  state.entries.sort(function (a, b) { return new Date(b.timestamp) - new Date(a.timestamp); });
  resetDateField('splitDate');
  document.getElementById('splitTotalAmount').value = ''; document.getElementById('splitTotalResult').value = ''; document.getElementById('splitNote').value = '';
  resetSplitEqual(); renderSplitSliders(); showToast('Split gespeichert');
});

setupDateField('splitDate');
