// Verlaufsdiagramm (SVG)

import { currentLang, currentCurrency, getCurrencySymbol, formatSignedEur } from './i18n.js';

export function renderTrendSvg(targetId, badgeId, items) {
  var container = document.getElementById(targetId), badge = document.getElementById(badgeId);
  var withRes = items.filter(function (x) { return x.result !== null && x.result !== undefined; })
    .slice().sort(function (a, b) { return new Date(a.timestamp) - new Date(b.timestamp); });

  if (!withRes.length) {
    badge.textContent = '–';
    badge.className = 'rounded-full border border-zinc-800 bg-[#0a0a0c] px-2.5 py-0.5 text-[11px] font-semibold tabular-nums text-zinc-400';
    container.innerHTML = '<div class="py-8 text-center text-xs text-zinc-500">Noch keine Einträge mit Ergebnis.</div>';
    return;
  }

  var cum = 0;
  var pts = withRes.map(function (x) {
    cum += Number(x.result) - Number(x.amount);
    return cum;
  });

  var last = pts[pts.length - 1];
  badge.textContent = formatSignedEur(last);
  badge.className = 'rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ' +
    (last >= 0 ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' : 'border-rose-500/40 bg-rose-500/15 text-rose-300');

  function shortAxisEur(v) {
    var sym = getCurrencySymbol();
    var rounded = Math.round(v);
    var sign = rounded > 0 ? '+' : (rounded < 0 ? '-' : '');
    var num = Math.abs(rounded).toLocaleString(currentLang === 'en' ? 'en-US' : 'de-DE');
    return (currentCurrency === 'USD' || currentCurrency === 'GBP')
      ? sign + sym + num
      : sign + num + ' ' + sym;
  }
  function shortDate(iso) {
    try {
      return new Date(iso).toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' });
    } catch (e) { return ''; }
  }

  var w = 560, h = 190;
  // Soll das Diagramm die Karte ausfüllen (PC), folgt die Höhe dem freien Platz
  if (container.hasAttribute('data-fill') && window.matchMedia && window.matchMedia('(min-width: 1024px)').matches && container.clientWidth && container.clientHeight) {
    h = Math.max(190, Math.round(w * container.clientHeight / container.clientWidth));
  }
  var padLeft = 58, padRight = 18, padTop = 18, padBottom = 26;
  var plotW = w - padLeft - padRight;
  var plotH = h - padTop - padBottom;

  var rawMin = Math.min.apply(null, pts.concat([0]));
  var rawMax = Math.max.apply(null, pts.concat([0]));
  var span = (rawMax - rawMin) || 1;
  var minV = rawMin - span * 0.08;
  var maxV = rawMax + span * 0.08;
  var adjSpan = (maxV - minV) || 1;

  function toX(i) {
    return pts.length === 1 ? padLeft + plotW / 2 : padLeft + (i / (pts.length - 1)) * plotW;
  }
  function toY(v) {
    return padTop + (1 - (v - minV) / adjSpan) * plotH;
  }

  var coords = pts.map(function (v, i) { return { x: toX(i), y: toY(v) }; });
  var zeroY = toY(0);
  var maxY = toY(rawMax);
  var minY = toY(rawMin);
  var zeroPct = Math.max(0, Math.min(100, (zeroY / h) * 100)).toFixed(2) + '%';

  var lineD = '';
  if (coords.length === 1) {
    lineD = 'M ' + coords[0].x.toFixed(1) + ',' + coords[0].y.toFixed(1) + ' L ' + (coords[0].x + 0.1).toFixed(1) + ',' + coords[0].y.toFixed(1);
  } else {
    lineD = 'M ' + coords[0].x.toFixed(1) + ',' + coords[0].y.toFixed(1);
    var tension = 0.22;
    for (var i = 0; i < coords.length - 1; i++) {
      var p0 = coords[i - 1] || coords[i];
      var p1 = coords[i];
      var p2 = coords[i + 1];
      var p3 = coords[i + 2] || p2;
      var cp1x = p1.x + (p2.x - p0.x) * tension;
      var cp1y = p1.y + (p2.y - p0.y) * tension;
      var cp2x = p2.x - (p3.x - p1.x) * tension;
      var cp2y = p2.y - (p3.y - p1.y) * tension;
      lineD += ' C ' + cp1x.toFixed(1) + ',' + cp1y.toFixed(1) + ' ' +
                       cp2x.toFixed(1) + ',' + cp2y.toFixed(1) + ' ' +
                       p2.x.toFixed(1) + ',' + p2.y.toFixed(1);
    }
  }

  var firstX = coords[0].x.toFixed(1);
  var lastX = coords[coords.length - 1].x.toFixed(1);
  var areaD = coords.length === 1
    ? ''
    : lineD + ' L ' + lastX + ',' + zeroY.toFixed(1) + ' L ' + firstX + ',' + zeroY.toFixed(1) + ' Z';

  var lineGradId = 'trendLineGrad_' + targetId;
  var areaGradId = 'trendAreaGrad_' + targetId;

  var yLabelsHtml = '';
  if (Math.abs(maxY - zeroY) > 16) {
    yLabelsHtml += '<line x1="' + padLeft + '" y1="' + maxY.toFixed(1) + '" x2="' + (w - padRight) + '" y2="' + maxY.toFixed(1) + '" stroke="#27272a" stroke-opacity="0.55" stroke-dasharray="3 4" stroke-width="1" />' +
      '<text x="' + (padLeft - 8) + '" y="' + (maxY + 3.5).toFixed(1) + '" text-anchor="end" fill="#71717a" font-size="10" style="font-variant-numeric:tabular-nums">' + shortAxisEur(rawMax) + '</text>';
  }
  yLabelsHtml += '<line x1="' + padLeft + '" y1="' + zeroY.toFixed(1) + '" x2="' + (w - padRight) + '" y2="' + zeroY.toFixed(1) + '" stroke="#3f3f46" stroke-dasharray="4 4" stroke-width="1" />' +
    '<text x="' + (padLeft - 8) + '" y="' + (zeroY + 3.5).toFixed(1) + '" text-anchor="end" fill="#a1a1aa" font-size="10" font-weight="600" style="font-variant-numeric:tabular-nums">' + shortAxisEur(0) + '</text>';
  if (Math.abs(minY - zeroY) > 16) {
    yLabelsHtml += '<line x1="' + padLeft + '" y1="' + minY.toFixed(1) + '" x2="' + (w - padRight) + '" y2="' + minY.toFixed(1) + '" stroke="#27272a" stroke-opacity="0.55" stroke-dasharray="3 4" stroke-width="1" />' +
      '<text x="' + (padLeft - 8) + '" y="' + (minY + 3.5).toFixed(1) + '" text-anchor="end" fill="#71717a" font-size="10" style="font-variant-numeric:tabular-nums">' + shortAxisEur(rawMin) + '</text>';
  }

  var xLabelsHtml = '';
  var yDate = (h - 6).toFixed(1);
  xLabelsHtml += '<text x="' + coords[0].x.toFixed(1) + '" y="' + yDate + '" text-anchor="' + (coords.length === 1 ? 'middle' : 'start') + '" fill="#71717a" font-size="10">' + shortDate(withRes[0].timestamp) + '</text>';
  if (coords.length >= 3) {
    var midIdx = Math.floor((coords.length - 1) / 2);
    xLabelsHtml += '<text x="' + coords[midIdx].x.toFixed(1) + '" y="' + yDate + '" text-anchor="middle" fill="#71717a" font-size="10">' + shortDate(withRes[midIdx].timestamp) + '</text>';
  }
  if (coords.length >= 2) {
    xLabelsHtml += '<text x="' + coords[coords.length - 1].x.toFixed(1) + '" y="' + yDate + '" text-anchor="end" fill="#71717a" font-size="10">' + shortDate(withRes[withRes.length - 1].timestamp) + '</text>';
  }

  container.innerHTML =
    '<svg viewBox="0 0 ' + w + ' ' + h + '" class="h-48 w-full overflow-visible md:h-56">' +
      '<defs>' +
        '<linearGradient id="' + lineGradId + '" x1="0" y1="0" x2="0" y2="' + h + '" gradientUnits="userSpaceOnUse">' +
          '<stop offset="0%" stop-color="#10b981" />' +
          '<stop offset="' + zeroPct + '" stop-color="#10b981" />' +
          '<stop offset="' + zeroPct + '" stop-color="#f43f5e" />' +
          '<stop offset="100%" stop-color="#f43f5e" />' +
        '</linearGradient>' +
        '<linearGradient id="' + areaGradId + '" x1="0" y1="0" x2="0" y2="' + h + '" gradientUnits="userSpaceOnUse">' +
          '<stop offset="0%" stop-color="#10b981" stop-opacity="0.5" />' +
          '<stop offset="' + zeroPct + '" stop-color="#10b981" stop-opacity="0.03" />' +
          '<stop offset="' + zeroPct + '" stop-color="#f43f5e" stop-opacity="0.03" />' +
          '<stop offset="100%" stop-color="#f43f5e" stop-opacity="0.5" />' +
        '</linearGradient>' +
      '</defs>' +
      yLabelsHtml +
      (areaD ? '<path class="trend-area-anim" d="' + areaD + '" fill="url(#' + areaGradId + ')" style="opacity:0;transition:opacity 0.9s ease 0.25s;" />' : '') +
      '<path class="trend-line-anim" fill="none" stroke="url(#' + lineGradId + ')" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" d="' + lineD + '" />' +
      xLabelsHtml +
    '</svg>';

  var line = container.querySelector('.trend-line-anim');
  var area = container.querySelector('.trend-area-anim');
  if (line && typeof line.getTotalLength === 'function') {
    var len = line.getTotalLength();
    line.style.strokeDasharray = String(len);
    line.style.strokeDashoffset = String(len);
    requestAnimationFrame(function () {
      line.style.transition = 'stroke-dashoffset 1.4s cubic-bezier(0.22, 1, 0.36, 1)';
      line.style.strokeDashoffset = '0';
      if (area) area.style.opacity = '1';
    });
  }
}
