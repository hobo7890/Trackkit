// Höchstgewinn-Kachel: wird von Hand auf der Rückseite eingetragen

import { formatEur } from './i18n.js';
import { state } from './state.js';
import { sb } from './supabase.js';
import { formatDateTime, roundCents, showToast, readEntryTimestamp, setupDateField, resetDateField } from './utils.js';

var card = document.getElementById('recordCard');
var tilt = document.getElementById('recordTilt');
var front = document.getElementById('recordFront');
var back = document.getElementById('recordBack');
var amountInput = document.getElementById('recordAmount');
var resultInput = document.getElementById('recordResult');
var saveBtn = document.getElementById('recordSaveBtn');
var record = null, recordUser = null;

function draw() {
  var has = Boolean(record);
  document.getElementById('recordEmpty').classList.toggle('hidden', has);
  document.getElementById('recordValues').classList.toggle('hidden', !has);
  if (!has) return;
  var amount = Number(record.amount), result = Number(record.result);
  document.getElementById('recordShowResult').textContent = formatEur(result);
  document.getElementById('recordShowAmount').textContent = formatEur(amount);
  document.getElementById('recordShowX').textContent = (result / amount).toLocaleString('de-DE', { maximumFractionDigits: 2 }) + 'x';
  document.getElementById('recordShowDate').textContent = formatDateTime(record.happened_at);
}

function setFlipped(flipped) {
  card.classList.toggle('is-flipped', flipped);
  back.inert = !flipped;
  front.inert = flipped;
  resetTilt();
  if (!flipped) return;
  // Vorhandenen Rekord zum Ändern vorausfüllen
  amountInput.value = record ? String(record.amount) : '';
  resultInput.value = record ? String(record.result) : '';
  resetDateField('recordDate');
  if (record) {
    var d = new Date(record.happened_at);
    var input = document.getElementById('recordDate');
    input.value = new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
    input.dispatchEvent(new Event('input'));
  }
}

export async function renderRecordCard() {
  var uid = state.currentUser && state.currentUser.id;
  if (uid !== recordUser) { record = null; recordUser = uid; setFlipped(false); }
  draw();
  if (!uid) return;
  var res = await sb.from('record_wins').select('amount, result, happened_at').eq('user_id', uid).maybeSingle();
  // Bei einem Ladefehler bleibt stehen, was da ist
  if (res.error || recordUser !== uid) return;
  record = res.data;
  draw();
}

front.addEventListener('click', function () { setFlipped(true); });
front.addEventListener('keydown', function (e) {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setFlipped(true); }
});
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
    var row = { user_id: state.currentUser.id, amount: amount, result: result, happened_at: time };
    var res = await sb.from('record_wins').upsert(row, { onConflict: 'user_id' });
    if (res.error) { console.error(res.error); showToast('Rekord nicht gespeichert', true); return; }
    record = row;
    draw();
    setFlipped(false);
    showToast('Rekord gespeichert');
  } finally {
    saveBtn.disabled = false;
  }
});

// Kippen nur mit der Maus, nicht am Touchscreen und nicht beim Eintippen
function resetTilt() { tilt.style.transform = ''; }
var canTilt = window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)').matches;
if (canTilt) {
  card.addEventListener('pointermove', function (e) {
    if (card.classList.contains('is-flipped')) return;
    var box = card.getBoundingClientRect();
    var x = (e.clientX - box.left) / box.width, y = (e.clientY - box.top) / box.height;
    tilt.style.transform = 'rotateX(' + ((0.5 - y) * 16).toFixed(1) + 'deg) rotateY(' + ((x - 0.5) * 16).toFixed(1) + 'deg)';
    card.style.setProperty('--gx', (x * 100).toFixed(0) + '%');
    card.style.setProperty('--gy', (y * 100).toFixed(0) + '%');
  });
  card.addEventListener('pointerleave', resetTilt);
}

setupDateField('recordDate');
back.inert = true;
