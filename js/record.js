// Höchstgewinn-Kachel

import { formatEur, formatSignedEur } from './i18n.js';
import { formatDateTime, escapeHtml, safeReadLS } from './utils.js';

var LS_MODE = 'trackkit_record_mode';
var lastItems = {}; // je Kachel, damit der Umschalter neu sortieren kann

function getMode() { return safeReadLS(LS_MODE, 'eur') === 'x' ? 'x' : 'eur'; }

function profit(e) { return Number(e.result) - Number(e.amount); }
function multiplier(e) { return Number(e.result) / Number(e.amount); }

// Bester Gewinn: nach Euro oder nach X. Trip-Bilanzen sind kein einzelner Gewinn
export function bestWin(items, mode) {
  var score = mode === 'x' ? multiplier : profit;
  return items.reduce(function (best, e) {
    var isWin = e.entryType !== 'trip_summary' && e.result !== null && e.result !== undefined &&
      Number(e.amount) > 0 && Number(e.result) > Number(e.amount);
    return isWin && (!best || score(e) > score(best)) ? e : best;
  }, null);
}

function formatX(value) {
  return value.toLocaleString('de-DE', { maximumFractionDigits: 2 }) + 'x';
}

function modeButton(mode, value, text) {
  return '<button type="button" data-record-mode="' + value + '" aria-pressed="' + (mode === value) + '" class="rounded-full border border-transparent px-3 py-1 text-[11px] font-semibold ' + (mode === value ? 'active-emerald' : 'text-zinc-400') + '">' + text + '</button>';
}

export function renderRecordCard(id, items) {
  var card = document.getElementById(id);
  lastItems[id] = items;
  var mode = getMode(), best = bestWin(items, mode);
  var head = '<div class="flex items-center justify-between gap-3">' +
    '<p class="text-[11px] font-semibold uppercase tracking-wider text-amber-300">Höchstgewinn</p>' +
    '<div class="inline-flex rounded-full border border-zinc-800 bg-[#0a0a0c] p-0.5">' + modeButton(mode, 'eur', '€') + modeButton(mode, 'x', 'X') + '</div>' +
  '</div>';

  var body;
  if (!best) {
    body = '<p class="py-4 text-center text-xs text-zinc-500">Noch kein Höchstgewinn</p>';
  } else {
    var eur = formatSignedEur(profit(best)), x = formatX(multiplier(best));
    var details = [best.player, best.location, String(best.note || '').replace(/\s*\(Split\)$/i, ''), formatDateTime(best.timestamp)]
      .filter(Boolean).map(escapeHtml).join(' · ');
    body = '<div class="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">' +
        '<span class="text-3xl font-bold tracking-tight tabular-nums text-amber-300">' + (mode === 'x' ? x : eur) + '</span>' +
        '<span class="text-sm font-semibold tabular-nums text-zinc-400">' + (mode === 'x' ? eur : x) + '</span>' +
      '</div>' +
      '<p class="mt-1 text-xs tabular-nums text-zinc-300">Einsatz ' + formatEur(best.amount) + ' · Auszahlung ' + formatEur(best.result) + '</p>' +
      '<p class="mt-0.5 break-words text-[11px] text-zinc-500">' + details + '</p>';
  }
  card.innerHTML = '<div class="flip-card-inner"><div class="flip-card-front record-card rounded-2xl border border-amber-400/30 p-4">' + head + body + '</div></div>';
}

document.addEventListener('click', function (e) {
  var btn = e.target.closest('[data-record-mode]');
  if (!btn) return;
  e.stopPropagation();
  try { localStorage.setItem(LS_MODE, JSON.stringify(btn.getAttribute('data-record-mode'))); } catch (err) {}
  Object.keys(lastItems).forEach(function (id) { renderRecordCard(id, lastItems[id]); });
});
