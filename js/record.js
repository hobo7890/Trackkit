// Höchstgewinn-Kachel: wird von Hand auf der Rückseite eingetragen

import { formatEur } from './i18n.js';
import { state } from './state.js';
import { sb } from './supabase.js';
import { formatDateTime, roundCents, escapeHtml, safeReadLS, showToast, readEntryTimestamp, setupDateField, resetDateField } from './utils.js';

var card = document.getElementById('recordCard');
var tilt = document.getElementById('recordTilt');
var front = document.getElementById('recordFront');
var back = document.getElementById('recordBack');
var amountInput = document.getElementById('recordAmount');
var resultInput = document.getElementById('recordResult');
var saveBtn = document.getElementById('recordSaveBtn');
var gameInput = document.getElementById('recordGame');
var friendCard = document.getElementById('friendRecordCard');
var records = [], recordUser = null;
var friendWins = [], friendRequest = 0;

var LS_MODE = 'trackkit_record_mode';
function getMode() { return safeReadLS(LS_MODE, 'eur') === 'x' ? 'x' : 'eur'; }
function factor(r) { return Number(r.result) / Number(r.amount); }
function formatX(r) { return factor(r).toLocaleString('de-DE', { maximumFractionDigits: 2 }) + 'x'; }
function big(r) { return getMode() === 'x' ? formatX(r) : formatEur(r.result); }
function small(r) { return getMode() === 'x' ? formatEur(r.result) : formatX(r); }

// Füllt eine Vorderseite. prefix ist 'record' oder 'friendRecord'
function fillFront(prefix, r) {
  var el = function (name) { return document.getElementById(prefix + name); };
  el('Empty').classList.toggle('hidden', Boolean(r));
  el('Values').classList.toggle('hidden', !r);
  el('Mode').textContent = getMode() === 'x' ? '⇄ €' : '⇄ X';
  el('Mode').classList.toggle('invisible', !r);
  if (!r) return;
  el('ShowResult').textContent = big(r);
  el('ShowX').textContent = small(r);
  el('ShowAmount').textContent = formatEur(r.amount);
  el('ShowGame').textContent = r.game || '';
  el('ShowDate').textContent = formatDateTime(r.happened_at);
}

// Nach dem aktuellen Modus: höchste Auszahlung oder höchstes X zuerst
function sortWins(list) {
  var x = getMode() === 'x';
  return list.slice().sort(function (a, b) { return x ? factor(b) - factor(a) : Number(b.result) - Number(a.result); });
}

var PLACES = [['🥇', 'rank-gold', 'text-amber-300'], ['🥈', 'rank-silver', 'text-slate-200'], ['🥉', 'rank-bronze', 'text-orange-400']];

// Die Kachel zeigt Platz 1, darunter stehen die besten drei
function draw() {
  var sorted = sortWins(records);
  fillFront('record', sorted[0] || null);
  document.getElementById('recordTopList').innerHTML = sorted.length ? sorted.slice(0, 3).map(function (r, i) {
    var place = PLACES[i];
    return '<li class="flex items-center justify-between gap-3 rounded-xl border border-zinc-800 bg-[#0a0a0c]/70 px-4 py-3">' +
      '<div class="flex items-center gap-4">' +
        '<span class="rounded-lg px-2.5 py-1 text-xs font-bold ' + place[1] + ' ' + place[2] + '">' + place[0] + ' #' + (i + 1) + '</span>' +
        '<span class="text-lg font-bold tabular-nums text-zinc-100">' + big(r) + '</span>' +
      '</div>' +
      '<div class="min-w-0 text-right">' +
        '<p class="truncate text-sm font-semibold text-zinc-100"><span class="tabular-nums">' + small(r) + '</span>' + (r.game ? ' <span class="ml-2">' + escapeHtml(r.game) + '</span>' : '') + '</p>' +
        '<p class="text-[11px] text-zinc-500">Einsatz <span class="tabular-nums">' + formatEur(r.amount) + '</span> · ' + new Date(r.happened_at).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) + '</p>' +
      '</div>' +
    '</li>';
  }).join('') : '<li class="rounded-xl border border-dashed border-zinc-800 p-4 text-center text-xs text-zinc-500">Noch keine Höchstgewinne eingetragen. Tippe auf die Kachel.</li>';
}

function drawFriends() {
  // Im Freunde-Tab zählt je Person nur der beste Gewinn
  var seen = {};
  var sorted = sortWins(friendWins).filter(function (r) { return !seen[r.user_id] && (seen[r.user_id] = true); });
  var top = sorted[0] || null;
  fillFront('friendRecord', top);
  document.getElementById('friendRecordName').textContent = top ? top.name : '';
  document.getElementById('friendRecordList').innerHTML = sorted.length ? sorted.map(function (r, i) {
    return '<li class="flex items-center justify-between gap-2 border-b border-white/10 py-1.5">' +
      '<span class="min-w-0"><span class="block truncate text-xs font-semibold text-fuchsia-50">' + (i + 1) + '. ' + escapeHtml(r.name) + '</span>' +
      '<span class="block truncate text-[10px] text-fuchsia-100/60">' + escapeHtml([r.game, formatDateTime(r.happened_at)].filter(Boolean).join(' · ')) + '</span></span>' +
      '<span class="shrink-0 text-right"><span class="block text-xs font-bold tabular-nums text-fuchsia-100">' + big(r) + '</span>' +
      '<span class="block text-[10px] tabular-nums text-fuchsia-100/60">' + small(r) + '</span></span>' +
    '</li>';
  }).join('') : '<li class="py-4 text-center text-xs text-fuchsia-100/60">Noch keine Gewinne eingetragen</li>';
}

// ids: alle Personen, die im Freunde-Tab gerade sichtbar sind
export async function renderFriendRecords(ids) {
  var request = ++friendRequest;
  friendWins = friendWins.filter(function (r) { return ids.indexOf(r.user_id) !== -1; });
  drawFriends();
  if (!ids.length) return;
  var res = await sb.from('record_wins').select('user_id, amount, result, game, happened_at').in('user_id', ids);
  if (res.error || request !== friendRequest) return;
  var uid = state.currentUser && state.currentUser.id;
  friendWins = (res.data || []).map(function (r) {
    var profile = r.user_id === uid ? state.myProfile : state.friendProfilesMap[r.user_id];
    return Object.assign({ name: (profile && profile.display_name) || 'Freund' }, r);
  });
  drawFriends();
}

function setFlipped(flipped) {
  card.classList.toggle('is-flipped', flipped);
  back.inert = !flipped;
  front.inert = flipped;
  tilt.style.transform = '';
  if (!flipped) return;
  // Jeder Eintrag ist ein neuer Gewinn, das Formular startet leer
  back.reset();
  resetDateField('recordDate');
}

export async function renderRecordCard() {
  var uid = state.currentUser && state.currentUser.id;
  if (uid !== recordUser) { records = []; recordUser = uid; setFlipped(false); }
  draw();
  if (!uid) return;
  var res = await sb.from('record_wins').select('amount, result, game, happened_at').eq('user_id', uid);
  // Bei einem Ladefehler bleibt stehen, was da ist
  if (res.error || recordUser !== uid) return;
  records = res.data || [];
  draw();
}

// Antippen dreht um, nur der kleine Umschalter nicht
function onFront(el, flip) {
  el.addEventListener('click', function (e) { if (!e.target.closest('button')) flip(); });
  el.addEventListener('keydown', function (e) {
    if (e.target === el && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); flip(); }
  });
}
onFront(front, function () { setFlipped(true); });

function toggleMode(e) {
  e.stopPropagation();
  try { localStorage.setItem(LS_MODE, JSON.stringify(getMode() === 'x' ? 'eur' : 'x')); } catch (err) {}
  draw();
  drawFriends();
}
document.getElementById('recordMode').addEventListener('click', toggleMode);
document.getElementById('friendRecordMode').addEventListener('click', toggleMode);

var friendFront = document.getElementById('friendRecordFront');
var friendBack = document.getElementById('friendRecordBack');
function setFriendFlipped(flipped) {
  friendCard.classList.toggle('is-flipped', flipped);
  friendBack.inert = !flipped;
  friendFront.inert = flipped;
  document.getElementById('friendRecordTilt').style.transform = '';
}
onFront(friendFront, function () { setFriendFlipped(true); });
friendBack.addEventListener('click', function () { setFriendFlipped(false); });
friendBack.inert = true;

document.getElementById('recordCancelBtn').addEventListener('click', function () { setFlipped(false); });

back.addEventListener('submit', async function (e) {
  e.preventDefault();
  if (!state.currentUser) return;
  var amount = roundCents(parseFloat(amountInput.value)), result = roundCents(parseFloat(resultInput.value));
  if (!(amount > 0)) { showToast('Bitte den Einsatz eingeben', true); return; }
  if (!(result > amount)) { showToast('Die Auszahlung muss höher als der Einsatz sein', true); return; }
  var time = readEntryTimestamp('recordDate');
  if (!time) { showToast('Das Datum darf nicht in der Zukunft liegen', true); return; }
  saveBtn.disabled = true;
  try {
    var row = { user_id: state.currentUser.id, amount: amount, result: result, game: gameInput.value.trim(), happened_at: time };
    var res = await sb.from('record_wins').insert(row);
    if (res.error) { console.error(res.error); showToast('Rekord nicht gespeichert', true); return; }
    records.push(row);
    draw();
    setFlipped(false);
    showToast('Rekord gespeichert');
  } finally {
    saveBtn.disabled = false;
  }
});

// Kippen nur mit der Maus, nicht am Touchscreen; Rückseite nur bei Freunden mitnehmen
var canTilt = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches;
function enableTilt(cardEl, tiltEl, allowFlipped) {
  if (!canTilt) return;
  cardEl.addEventListener('pointermove', function (e) {
    if (!allowFlipped && cardEl.classList.contains('is-flipped')) return;
    var box = cardEl.getBoundingClientRect();
    var x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
    tiltEl.style.transform = 'rotateX(' + ((0.5 - y) * 16).toFixed(1) + 'deg) rotateY(' + ((x - 0.5) * 16).toFixed(1) + 'deg)';
    cardEl.style.setProperty('--gx', (x * 100).toFixed(0) + '%');
    cardEl.style.setProperty('--gy', (y * 100).toFixed(0) + '%');
  });
  cardEl.addEventListener('pointerleave', function () { tiltEl.style.transform = ''; });
}
enableTilt(card, tilt, false);
enableTilt(friendCard, document.getElementById('friendRecordTilt'), true);

setupDateField('recordDate');
back.inert = true;
