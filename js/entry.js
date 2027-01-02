// Einzel-Eintrag: Spieler, Anbieter, Betrag, Spiel und Sportwette

import { getAllGames, syncLocationFilters } from './filters.js';
import { currentLang, formatEur } from './i18n.js';
import { MAX_PRIMARY_LOCATIONS, state } from './state.js';
import { sb } from './supabase.js';
import { roundCents, escapeHtml, showToast, readEntryTimestamp, setupDateField, resetDateField } from './utils.js';

var selectedAmount = null;
var moreLocationsOpen = false;
var inlineLocOpen = false;
var playerChipsEl = document.getElementById('playerChips');
var noPlayersHintEl = document.getElementById('noPlayersHint');
var entryPlayerInput = document.getElementById('entryPlayer');
var entryAmountInput = document.getElementById('entryAmount');
var entryLocationInput = document.getElementById('entryLocation');
var entryNoteInput = document.getElementById('entryNote');
var entryResultInput = document.getElementById('entryResult');
var resultZeroBtn = document.getElementById('resultZeroBtn');
var entryForm = document.getElementById('entryForm');
var noLocationsHintEl = document.getElementById('noLocationsHint');
var primaryLocationBtnsEl = document.getElementById('primaryLocationBtns');
var secondaryLocationsBoxEl = document.getElementById('secondaryLocationsBox');
var secondaryLocationChipsEl = document.getElementById('secondaryLocationChips');
var toggleMoreLocationsBtn = document.getElementById('toggleMoreLocationsBtn');
var toggleMoreLocationsLabel = document.getElementById('toggleMoreLocationsLabel');
var toggleMoreLocationsChevron = document.getElementById('toggleMoreLocationsChevron');
var inlineLocBoxEl = document.getElementById('inlineLocBox');
var inlineLocInput = document.getElementById('inlineLocInput');
var inlineLocSaveBtn = document.getElementById('inlineLocSaveBtn');
var gameSuggestionsBox = document.getElementById('gameSuggestionsBox');

export function renderPlayerChips() {
  if (!state.players.length) { playerChipsEl.innerHTML = ''; noPlayersHintEl.classList.remove('hidden'); state.selectedPlayer = ''; entryPlayerInput.value = ''; return; }
  noPlayersHintEl.classList.add('hidden');
  if (!state.selectedPlayer || state.players.indexOf(state.selectedPlayer) === -1) state.selectedPlayer = state.players[0];
  entryPlayerInput.value = state.selectedPlayer;
  playerChipsEl.innerHTML = state.players.map(function (p) {
    var active = p === state.selectedPlayer ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-300 hover:border-zinc-600';
    return '<button type="button" data-player="' + escapeHtml(p) + '" class="player-chip rounded-xl border px-3.5 py-2 text-xs font-semibold ' + active + '">' + escapeHtml(p) + '</button>';
  }).join('');
}
playerChipsEl.addEventListener('click', function (e) {
  var btn = e.target.closest('.player-chip');
  if (btn) { state.selectedPlayer = btn.getAttribute('data-player'); renderPlayerChips(); }
});

export function isSportsbookLocation(locName) {
  return /sportwetten/i.test(String(locName || ''));
}

var selectedBetType = 'Einzelwette';

var sportsResultMode = ''; // '' | 'zero' | 'cashout' | 'win'

function getEffectiveBetOdds() {
  var inp = document.getElementById('entryOdds');
  var val = parseFloat(inp && inp.value);
  if (!isNaN(val) && val >= 1.01) return val;
  return 2.00;
}

function clearOddsError() {
  var oddsInp = document.getElementById('entryOdds');
  var oddsPill = oddsInp ? oddsInp.closest('.rounded-full') : null;
  if (oddsPill) {
    oddsPill.classList.remove('border-rose-500', 'ring-1', 'ring-rose-500/50');
    oddsPill.classList.add('border-zinc-800');
  }
}

function getPotentialPayout() {
  var amt = parseFloat(entryAmountInput && entryAmountInput.value);
  if (isNaN(amt) || amt <= 0) return null;
  return roundCents(amt * getEffectiveBetOdds());
}

function syncSportsResultButtons() {
  var zeroBtn = document.getElementById('sportsZeroBtn');
  var cashoutBtn = document.getElementById('sportsCashoutBtn');
  var winBtn = document.getElementById('sportsWinBtn');
  var payout = getPotentialPayout();

  if (winBtn) {
    winBtn.textContent = payout !== null
      ? (currentLang === 'en' ? 'Win: ' : 'Gewinn: ') + formatEur(payout)
      : (currentLang === 'en' ? 'Win: –' : 'Gewinn: –');
  }
  if (zeroBtn) zeroBtn.classList.toggle('active-red', sportsResultMode === 'zero');
  if (cashoutBtn) cashoutBtn.classList.toggle('active-emerald', sportsResultMode === 'cashout');
  if (winBtn) winBtn.classList.toggle('active-emerald', sportsResultMode === 'win');
}

function syncEntryNoteFieldLabel(locName) {
  var isSports = isSportsbookLocation(locName);
  var labelEl = document.querySelector('label[for="entryNote"]');
  var inputEl = document.getElementById('entryNote');
  var betWrap = document.getElementById('betTypeWrap');
  var oddsWrap = document.getElementById('betOddsWrap');
  var resultSectionWrap = document.getElementById('resultSectionWrap');
  var stdResWrap = document.getElementById('standardResultWrap');
  var sportsResWrap = document.getElementById('sportsResultButtonsWrap');

  var bottomGrid = document.getElementById('entryBottomGrid');
  var noteWrap = document.getElementById('noteAutocompleteWrap');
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
    labelEl.classList.remove('text-center');
  }
  if (inputEl) {
    inputEl.placeholder = isSports
      ? 'Optional: z.B. Champions League, Bundesliga, WM, Fußball…'
      : (currentLang === 'en' ? 'e.g. Blackjack, Book of Ra, Slots…' : 'z.B. Blackjack, Book of Ra, Slots…');
    inputEl.classList.toggle('text-center', isSports);
    inputEl.classList.toggle('max-w-xl', isSports);
    inputEl.classList.toggle('mx-auto', isSports);
  }
  if (betWrap) betWrap.classList.toggle('hidden', !isSports);
  if (oddsWrap) oddsWrap.classList.toggle('hidden', !isSports);
  if (resultSectionWrap) {
    resultSectionWrap.classList.toggle('hidden', isSports);
    if (isSports) {
      entryResultInput.value = '';
      sportsResultMode = '';
      syncResultZeroButton();
    }
  }
  if (stdResWrap) stdResWrap.classList.toggle('hidden', isSports);
  if (sportsResWrap) sportsResWrap.classList.toggle('hidden', !isSports);
  if (isSports) syncSportsResultButtons();

  var submitBtn = document.getElementById('submitEntryBtn');
  if (submitBtn) {
    submitBtn.textContent = isSports ? 'Wette Platzieren' : 'Eintrag Speichern';
  }
}

var sportsZeroBtn = document.getElementById('sportsZeroBtn');
var sportsCashoutBtn = document.getElementById('sportsCashoutBtn');
var sportsWinBtn = document.getElementById('sportsWinBtn');

if (sportsZeroBtn) {
  sportsZeroBtn.addEventListener('click', function () {
    if (sportsResultMode === 'zero') {
      sportsResultMode = '';
      entryResultInput.value = '';
    } else {
      sportsResultMode = 'zero';
      entryResultInput.value = '0';
    }
    syncSportsResultButtons();
  });
}

if (sportsCashoutBtn) {
  sportsCashoutBtn.addEventListener('click', function () {
    if (sportsResultMode === 'cashout') {
      sportsResultMode = '';
      entryResultInput.value = '';
    } else {
      sportsResultMode = 'cashout';
      entryResultInput.value = '';
    }
    syncSportsResultButtons();
  });
}

if (sportsWinBtn) {
  sportsWinBtn.addEventListener('click', function () {
    var payout = getPotentialPayout();
    if (payout === null) {
      showToast('Bitte zuerst Einsatz eingeben', true);
      return;
    }
    if (sportsResultMode === 'win') {
      sportsResultMode = '';
      entryResultInput.value = '';
    } else {
      sportsResultMode = 'win';
      entryResultInput.value = String(payout.toFixed(2));
    }
    syncSportsResultButtons();
  });
}

entryAmountInput.addEventListener('input', syncSportsResultButtons);
document.addEventListener('input', function (e) {
  if (e.target && e.target.id === 'entryOdds') {
    clearOddsError();
    syncSportsResultButtons();
  }
});
document.addEventListener('click', function (e) {
  if (e.target && (e.target.closest('.odds-digit-btn') || e.target.closest('#oddsClearBtn') || e.target.closest('.quick-amt'))) {
    syncSportsResultButtons();
  }
});

function addBetOddsDelta(delta) {
  var inp = document.getElementById('entryOdds');
  if (!inp) return;
  var current = parseFloat(inp.value);
  if (isNaN(current)) current = 2.00;
  var next = Math.max(1.01, Math.round((current + delta) * 100) / 100);
  inp.value = next.toFixed(2);
}

var betOddsWrapEl = document.getElementById('betOddsWrap');
if (betOddsWrapEl) {
  betOddsWrapEl.addEventListener('click', function (e) {
    var btn = e.target.closest('.odds-digit-btn');
    if (!btn) return;
    var delta = parseFloat(btn.getAttribute('data-odds-delta'));
    if (!isNaN(delta)) {
      addBetOddsDelta(delta);
      clearOddsError();
    }
  });
}

var oddsClearBtn = document.getElementById('oddsClearBtn');
if (oddsClearBtn) {
  oddsClearBtn.addEventListener('click', function () {
    var inp = document.getElementById('entryOdds');
    if (inp) inp.value = '';
  });
}

var betTypeWrapEl = document.getElementById('betTypeWrap');
if (betTypeWrapEl) {
  betTypeWrapEl.addEventListener('click', function (e) {
    var btn = e.target.closest('.bet-type-btn');
    if (!btn) return;
    selectedBetType = btn.getAttribute('data-bet-type') || 'Einzelwette';
    var hiddenInp = document.getElementById('entryBetType');
    if (hiddenInp) hiddenInp.value = selectedBetType;
    betTypeWrapEl.querySelectorAll('.bet-type-btn').forEach(function (b) {
      b.classList.toggle('active-emerald', b === btn);
    });
  });
}

export function renderLocationButtons() {
  if (!state.locations.length) {
    noLocationsHintEl.classList.remove('hidden'); primaryLocationBtnsEl.classList.add('hidden'); primaryLocationBtnsEl.innerHTML = '';
    toggleMoreLocationsBtn.classList.add('hidden'); secondaryLocationsBoxEl.classList.add('hidden'); state.selectedLocation = ''; entryLocationInput.value = ''; return;
  }
  noLocationsHintEl.classList.add('hidden');
  if (!state.selectedLocation || state.locations.indexOf(state.selectedLocation) === -1) state.selectedLocation = state.primaryLocations[0] || state.locations[0] || '';
  entryLocationInput.value = state.selectedLocation;
  syncEntryNoteFieldLabel(state.selectedLocation);
  var activePrimaries = state.primaryLocations.filter(function (l) { return state.locations.indexOf(l) !== -1; }).slice(0, MAX_PRIMARY_LOCATIONS);
  if (activePrimaries.length > 0) {
    primaryLocationBtnsEl.classList.remove('hidden');
    var cols = activePrimaries.length === 2 ? 'grid-cols-2' : (activePrimaries.length >= 3 ? 'grid-cols-3' : 'grid-cols-1');
    primaryLocationBtnsEl.className = 'grid gap-2.5 ' + cols + ' md:flex md:flex-wrap md:justify-center md:gap-2';
    primaryLocationBtnsEl.innerHTML = activePrimaries.map(function (loc) {
      var active = loc === state.selectedLocation ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-200 hover:border-zinc-600';
      return '<button type="button" data-loc="' + escapeHtml(loc) + '" class="loc-btn truncate rounded-xl border px-2 py-3 text-center text-sm font-semibold md:px-5 md:py-2 md:text-xs ' + active + '">' + escapeHtml(loc) + '</button>';
    }).join('');
  } else { primaryLocationBtnsEl.classList.add('hidden'); primaryLocationBtnsEl.innerHTML = ''; }
  var extraLocs = state.locations.filter(function (l) { return activePrimaries.indexOf(l) === -1; });
  if (activePrimaries.length === 0) { toggleMoreLocationsBtn.classList.add('hidden'); secondaryLocationsBoxEl.classList.remove('hidden'); }
  else {
    toggleMoreLocationsBtn.classList.remove('hidden');
    secondaryLocationsBoxEl.classList.toggle('hidden', !moreLocationsOpen);
    toggleMoreLocationsChevron.style.transform = moreLocationsOpen ? 'rotate(180deg)' : '';
    toggleMoreLocationsLabel.textContent = moreLocationsOpen ? 'Weniger' : 'Mehr';
  }
  secondaryLocationChipsEl.innerHTML = extraLocs.map(function (loc) {
    var active = loc === state.selectedLocation ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-300 hover:border-zinc-600';
    return '<button type="button" data-loc="' + escapeHtml(loc) + '" class="loc-btn rounded-xl border px-3 py-1.5 text-xs font-medium ' + active + '">' + escapeHtml(loc) + '</button>';
  }).join('') + '<button type="button" id="openInlineLocBtn" class="rounded-xl border border-dashed border-zinc-700 bg-[#0a0a0c] px-3 py-1.5 text-xs font-medium text-zinc-400 hover:border-emerald-500 hover:text-emerald-300">+ Anbieter</button>';
  inlineLocBoxEl.classList.toggle('hidden', !inlineLocOpen);
}

function handleLocationClick(e) {
  var openBtn = e.target.closest('#openInlineLocBtn');
  if (openBtn) { inlineLocOpen = !inlineLocOpen; renderLocationButtons(); if (inlineLocOpen) inlineLocInput.focus(); return; }
  var btn = e.target.closest('.loc-btn');
  if (btn) { state.selectedLocation = btn.getAttribute('data-loc'); renderLocationButtons(); }
}
primaryLocationBtnsEl.addEventListener('click', handleLocationClick);
secondaryLocationChipsEl.addEventListener('click', handleLocationClick);
toggleMoreLocationsBtn.addEventListener('click', function () { moreLocationsOpen = !moreLocationsOpen; renderLocationButtons(); });
inlineLocSaveBtn.addEventListener('click', async function () {
  var val = (inlineLocInput.value || '').trim();
  if (!val || !state.currentUser) return;
  if (state.locations.indexOf(val) === -1) {
    var res = await sb.from('locations').insert({ user_id: state.currentUser.id, name: val, is_primary: false });
    if (res.error) { showToast('Fehler beim Speichern', true); return; }
    state.locations.push(val);
  }
  state.selectedLocation = val; inlineLocInput.value = ''; inlineLocOpen = false;
  renderLocationButtons(); syncLocationFilters(); showToast('Anbieter hinzugefügt');
});

function syncPresetButtons() {
  document.querySelectorAll('.quick-amt').forEach(function (btn) { btn.classList.toggle('active-emerald', selectedAmount === Number(btn.getAttribute('data-preset'))); });
}
document.querySelectorAll('.quick-amt').forEach(function (btn) {
  btn.addEventListener('click', function () { selectedAmount = Number(btn.getAttribute('data-preset')); entryAmountInput.value = String(selectedAmount); syncPresetButtons(); });
});
entryAmountInput.addEventListener('input', function () { var v = parseFloat(entryAmountInput.value); selectedAmount = isNaN(v) ? null : v; syncPresetButtons(); });
function syncResultZeroButton() { resultZeroBtn.classList.toggle('active-red', entryResultInput.value.trim() === '0'); }
resultZeroBtn.addEventListener('click', function () { entryResultInput.value = entryResultInput.value.trim() === '0' ? '' : '0'; syncResultZeroButton(); });
entryResultInput.addEventListener('input', syncResultZeroButton);

function renderGameSuggestions() {
  var q = (entryNoteInput.value || '').trim().toLowerCase();
  var list = getAllGames().filter(function (g) { return !q || g.toLowerCase().indexOf(q) !== -1; }).slice(0, 6);
  if (!list.length) { gameSuggestionsBox.classList.add('hidden'); return; }
  gameSuggestionsBox.innerHTML = list.map(function (g) { return '<button type="button" data-game="' + escapeHtml(g) + '" class="game-sug block w-full px-3.5 py-2 text-left text-xs text-zinc-200 hover:bg-zinc-800/80">' + escapeHtml(g) + '</button>'; }).join('');
  gameSuggestionsBox.classList.remove('hidden');
}
entryNoteInput.addEventListener('focus', renderGameSuggestions);
entryNoteInput.addEventListener('input', renderGameSuggestions);
gameSuggestionsBox.addEventListener('click', function (e) { var btn = e.target.closest('.game-sug'); if (btn) { entryNoteInput.value = btn.getAttribute('data-game'); gameSuggestionsBox.classList.add('hidden'); } });
document.addEventListener('click', function (e) { if (!e.target.closest('#noteAutocompleteWrap')) gameSuggestionsBox.classList.add('hidden'); });

entryForm.addEventListener('submit', async function (e) {
  e.preventDefault();
  if (!state.currentUser || !state.selectedPlayer || !state.selectedLocation) return;
  var amount = parseFloat(entryAmountInput.value);
  if (isNaN(amount) || amount <= 0) { showToast('Bitte einen Betrag eingeben', true); return; }
  var rawRes = entryResultInput.value.trim();
  var result = rawRes === '' ? null : parseFloat(rawRes);
  var rawNote = (entryNoteInput.value || '').trim();
  var oddsInp = document.getElementById('entryOdds');
  var oddsVal = parseFloat(oddsInp && oddsInp.value);
  var isSports = isSportsbookLocation(state.selectedLocation);
  var hasOdds = isSports && !isNaN(oddsVal) && oddsVal >= 1.01;

  var oddsPill = oddsInp ? oddsInp.closest('.rounded-full') : null;
  if (isSports && !hasOdds) {
    showToast('Bitte Quote angeben (mind. 1.01)', true);
    if (oddsPill) {
      oddsPill.classList.add('border-rose-500', 'ring-1', 'ring-rose-500/50');
    }
    return;
  }
  if (oddsPill) {
    oddsPill.classList.remove('border-rose-500', 'ring-1', 'ring-rose-500/50');
  }

  // Ohne Ergebnis wird nicht gespeichert. Sportwetten dürfen offen bleiben und werden später ausgewertet.
  if (!isSports && (result === null || isNaN(result) || result < 0)) {
    showToast('Endbetrag fehlt – bei Totalverlust bitte 0 eintragen', true);
    entryResultInput.focus();
    return;
  }

  var entryTime = readEntryTimestamp('entryDate');
  if (!entryTime) { showToast('Das Datum darf nicht in der Zukunft liegen', true); return; }

  var oddsSuffix = hasOdds ? ' @ ' + oddsVal.toFixed(2) : '';
  var note = isSportsbookLocation(state.selectedLocation)
    ? (rawNote ? selectedBetType + ' · ' + rawNote + oddsSuffix : selectedBetType + oddsSuffix)
    : rawNote;
  var submitBtn = document.getElementById('submitEntryBtn');
  submitBtn.disabled = true;
  try {
    if (note && state.games.indexOf(note) === -1) { await sb.from('games').insert({ user_id: state.currentUser.id, name: note }); state.games.unshift(note); }
    var res = await sb.from('entries').insert({
      user_id: state.currentUser.id, player_name: state.selectedPlayer, type: 'deposit',
      amount: roundCents(amount), location_name: state.selectedLocation, note: note,
      result: result !== null ? roundCents(result) : null, timestamp: entryTime
    }).select().single();
    if (res.error) throw res.error;
    state.entries.unshift({
      id: res.data.id, userId: res.data.user_id, player: res.data.player_name, type: res.data.type,
      amount: Number(res.data.amount), location: res.data.location_name, note: res.data.note || '',
      result: res.data.result !== null ? Number(res.data.result) : null, splitGroupId: res.data.split_group_id || null, timestamp: res.data.timestamp
    });
    state.entries.sort(function (a, b) { return new Date(b.timestamp) - new Date(a.timestamp); });
    resetDateField('entryDate');
    entryAmountInput.value = ''; entryNoteInput.value = ''; entryResultInput.value = ''; if (oddsInp) oddsInp.value = ''; selectedAmount = null;
    sportsResultMode = '';
    syncPresetButtons(); syncResultZeroButton(); syncSportsResultButtons(); showToast('Gespeichert');
  } catch (err) { showToast('Fehler beim Speichern', true); } finally { submitBtn.disabled = false; }
});

setupDateField('entryDate');
