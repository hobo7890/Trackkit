// Allgemeine Hilfsfunktionen ohne Bezug zu einem bestimmten Bereich der App

export function safeReadLS(key, fallback) {
  try {
    var raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    var parsed = JSON.parse(raw);
    return parsed !== null && parsed !== undefined ? parsed : fallback;
  } catch (err) { return fallback; }
}

export function roundCents(val) { return Math.round(Number(val) * 100) / 100; }

export function formatDateTime(iso) {
  try {
    var d = new Date(iso);
    return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' }) + ' · ' +
      d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  } catch (e) { return ''; }
}

// Liest das optionale Datumsfeld: leer = jetzt, ungültig oder in der Zukunft = null
export function readEntryTimestamp(inputId) {
  const value = document.getElementById(inputId).value;
  if (!value) return new Date().toISOString();
  const date = new Date(value);
  if (isNaN(date.getTime()) || date.getTime() > Date.now() + 5 * 60000) return null;
  return date.toISOString();
}

// Zeigt das gewählte Datum im kleinen Feld an und öffnet beim Klick die Auswahl
export function setupDateField(inputId) {
  const input = document.getElementById(inputId);
  const text = document.getElementById(inputId + 'Text');
  const show = function () {
    text.textContent = input.value ? formatDateTime(input.value).replace(' · ', ' ') : 'tt.mm.jjjj';
  };
  input.addEventListener('input', show);
  input.addEventListener('change', show);
  input.addEventListener('click', function () {
    // Mit "jetzt" vorbelegen, damit ein Klick auf ein anderes Datum genügt
    if (!input.value) {
      const now = new Date();
      input.value = new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      show();
    }
    try { input.showPicker(); } catch (e) {}
  });
}

export function resetDateField(inputId) {
  const input = document.getElementById(inputId);
  input.value = '';
  input.dispatchEvent(new Event('input'));
}

export function escapeHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

let toastTimer = null;

// Grün: hat geklappt. Rot: Fehler, Löschen, Ablehnen oder etwas ist nicht möglich
// Ton: true bzw. 'negative' ist rot, sonst grün. Der dritte Wert hat Vorrang
export function showToast(msg, isError, tone) {
  const negative = tone ? tone === 'negative' : (isError === true || isError === 'negative');
  const toastEl = document.getElementById('toast');
  toastEl.textContent = msg;
  toastEl.classList.toggle('border-emerald-500/40', !negative);
  toastEl.classList.toggle('text-emerald-300', !negative);
  toastEl.classList.toggle('border-rose-500/50', negative);
  toastEl.classList.toggle('text-rose-300', negative);
  toastEl.classList.remove('opacity-0', 'translate-y-2');
  toastEl.classList.add('opacity-100', 'translate-y-0');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    toastEl.classList.remove('opacity-100', 'translate-y-0');
    toastEl.classList.add('opacity-0', 'translate-y-2');
  }, 2400);
}
