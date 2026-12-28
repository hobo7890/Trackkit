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
    return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + ' · ' +
      d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
  } catch (e) { return ''; }
}

export function escapeHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

let toastTimer = null;

export function showToast(msg, isError) {
  const toastEl = document.getElementById('toast');
  toastEl.textContent = msg;
  toastEl.classList.toggle('border-emerald-500/40', !isError);
  toastEl.classList.toggle('text-emerald-300', !isError);
  toastEl.classList.toggle('border-rose-500/50', Boolean(isError));
  toastEl.classList.toggle('text-rose-300', Boolean(isError));
  toastEl.classList.remove('opacity-0', 'translate-y-2');
  toastEl.classList.add('opacity-100', 'translate-y-0');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () {
    toastEl.classList.remove('opacity-100', 'translate-y-0');
    toastEl.classList.add('opacity-0', 'translate-y-2');
  }, 2400);
}
