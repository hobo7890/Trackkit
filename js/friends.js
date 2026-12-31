// Freunde: Anfragen, Verwaltung, Filter und Rangliste

import { renderTrendSvg } from './chart.js';
import { matchesTimeFilter, isPrivateOrCompletedTripEntry } from './filters.js';
import { currentLang, t, formatEur, formatSignedEur, animateNumber } from './i18n.js';
import { state } from './state.js';
import { openStatsModal } from './stats.js';
import { sb } from './supabase.js';
import { openConfirm } from './ui.js';
import { safeReadLS, escapeHtml, showToast } from './utils.js';

// loadAllData kommt aus main.js und wird beim Start übergeben
let loadAllData;
export function initFriends(deps) {
  loadAllData = deps.loadAllData;
}

document.getElementById('copyFriendCodeBtn').addEventListener('click', async function () {
  var code = ((state.myProfile && state.myProfile.friend_code) || document.getElementById('myFriendCodeDisplay').textContent || '').trim();
  if (!code || (code.indexOf('-') === -1 && code.indexOf('TRK') === -1)) {
    showToast('Kein Code verfügbar', true);
    return;
  }
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(code);
      showToast('Code kopiert: ' + code);
      return;
    }
  } catch (err) {}
  try {
    var ta = document.createElement('textarea');
    ta.value = code;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-9999px';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    var ok = document.execCommand('copy');
    ta.remove();
    showToast(ok ? 'Code kopiert: ' + code : 'Kopieren blockiert – bitte manuell markieren', !ok);
  } catch (err2) {
    showToast('Kopieren nicht möglich', true);
  }
});

document.getElementById('addFriendForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  if (!state.currentUser) return;
  var inp = document.getElementById('friendCodeInput');
  var code = (inp.value || '').trim().toUpperCase();
  if (!code) return;

  var btn = document.getElementById('addFriendBtn');
  btn.disabled = true;
  try {
    var lookup = await sb.rpc('lookup_profile_by_friend_code', { target_code: code });
    if (lookup.error) throw lookup.error;
    var target = lookup.data && lookup.data[0];
    if (!target) { showToast('Kein Account mit diesem Code gefunden', true); return; }
    if (target.id === state.currentUser.id) { showToast('Du kannst dich nicht selbst adden', true); return; }

    var existing = state.friendships.find(function (f) {
      return (f.requester_id === state.currentUser.id && f.addressee_id === target.id) ||
             (f.requester_id === target.id && f.addressee_id === state.currentUser.id);
    });
    if (existing) {
      showToast(existing.status === 'accepted' ? 'Bereits befreundet' : 'Anfrage existiert bereits', true);
      return;
    }

    var ins = await sb.from('friendships').insert({
      requester_id: state.currentUser.id,
      addressee_id: target.id,
      status: 'pending'
    });
    if (ins.error) throw ins.error;
    inp.value = '';
    await loadAllData();
    showToast('Anfrage an ' + (target.display_name || code) + ' gesendet');
  } catch (err) {
    showToast('Anfrage fehlgeschlagen', true);
  } finally {
    btn.disabled = false;
  }
});

// Ausgeblendete Freunde merkt sich nur dieser Browser, getrennt je Account
function hiddenKey() { return 'trackkit_hidden_friends_' + (state.currentUser ? state.currentUser.id : ''); }
function getHiddenIds() {
  var list = safeReadLS(hiddenKey(), []);
  return Array.isArray(list) ? list : [];
}
function setFriendHidden(peerId, hide) {
  var list = getHiddenIds().filter(function (id) { return id !== peerId; });
  if (hide) list.push(peerId);
  try { localStorage.setItem(hiddenKey(), JSON.stringify(list)); }
  catch (e) { showToast('Konnte nicht gespeichert werden', true); }
  renderFriendsTab();
}

function eyeButton(peerId, name, hidden) {
  var label = (hidden ? 'Einblenden: ' : 'Ausblenden: ') + name;
  return '<button type="button" data-' + (hidden ? 'show' : 'hide') + '-friend="' + escapeHtml(peerId) + '" aria-label="' + escapeHtml(label) + '" title="' + escapeHtml(label) + '" class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-zinc-500 hover:text-emerald-300">' +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="h-4 w-4"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>' + (hidden ? '<path d="M3 3l18 18"/>' : '') + '</svg>' +
  '</button>';
}

function renderHiddenFriends(hiddenIds) {
  var box = document.getElementById('hiddenFriendsBox');
  box.classList.toggle('hidden', !hiddenIds.length);
  document.getElementById('hiddenFriendsSummary').textContent = 'Ausgeblendete Freunde (' + hiddenIds.length + ')';
  document.getElementById('hiddenFriendsList').innerHTML = hiddenIds.map(function (peerId) {
    var name = (state.friendProfilesMap[peerId] || {}).display_name || 'Freund';
    return '<div class="flex items-center justify-between gap-3 py-1 pl-4 pr-1">' +
      '<span class="min-w-0 truncate text-sm text-zinc-400">' + escapeHtml(name) + '</span>' +
      eyeButton(peerId, name, true) +
    '</div>';
  }).join('');
}

function getAcceptedFriendsPool() {
  var uid = state.currentUser ? state.currentUser.id : '';
  var accepted = state.friendships.filter(function (f) { return f.status === 'accepted'; });
  var hiddenIds = getHiddenIds();
  var acceptedIds = accepted.map(function (f) { return f.requester_id === uid ? f.addressee_id : f.requester_id; });
  var friendCount = acceptedIds.length;
  // Ab hier zählt nur, wer nicht ausgeblendet ist
  var hidden = acceptedIds.filter(function (id) { return hiddenIds.indexOf(id) !== -1; });
  acceptedIds = acceptedIds.filter(function (id) { return hiddenIds.indexOf(id) === -1; });
  var baseEntries = state.friendEntries.filter(function (x) {
    return acceptedIds.indexOf(x.userId) !== -1 && isPrivateOrCompletedTripEntry(x);
  });
  return { friendCount: friendCount, hiddenIds: hidden, acceptedIds: acceptedIds, entries: baseEntries };
}

// Bei "Alle Freunde" zählt der eigene Account mit, so wie in der Rangliste
function getEntriesForSelection(pool, selected) {
  if (selected !== 'all') return pool.entries.filter(function (x) { return x.userId === selected; });
  if (!pool.friendCount) return [];
  return pool.entries.concat(state.entries.filter(isPrivateOrCompletedTripEntry));
}

function syncFriendsDependentFilters() {
  var fFriend = document.getElementById('friendsFriendFilter');
  var fTime = document.getElementById('friendsTimeFilter');
  var fLoc = document.getElementById('friendsLocationFilter');
  var fGame = document.getElementById('friendsGameFilter');
  if (!fFriend || !fTime || !fLoc || !fGame) return;

  var pool = getAcceptedFriendsPool();
  var prevFriend = fFriend.value || 'all';
  var prevTime = fTime.value || 'all';
  var prevLoc = fLoc.value || 'all';
  var prevGame = fGame.value || 'all';
  var now = new Date();

  // 1. Freund-Dropdown (immer alle bestätigten Freunde)
  var friendOpts = pool.acceptedIds.map(function (peerId) {
    var prof = state.friendProfilesMap[peerId] || { display_name: 'Freund' };
    return { id: peerId, name: prof.display_name || 'Freund' };
  }).sort(function (a, b) { return a.name.localeCompare(b.name, 'de'); });

  fFriend.innerHTML = '<option value="all">Alle Freunde</option>' + friendOpts.map(function (fo) {
    return '<option value="' + escapeHtml(fo.id) + '">' + escapeHtml(fo.name) + '</option>';
  }).join('');
  var validFriendIds = friendOpts.map(function (fo) { return fo.id; });
  fFriend.value = validFriendIds.indexOf(prevFriend) !== -1 ? prevFriend : 'all';

  // 2. Basis nach Freund
  var byFriend = getEntriesForSelection(pool, fFriend.value);

  // Zeit-Auswahl ggf. beibehalten
  fTime.value = (prevTime === 'today' || prevTime === 'month') ? prevTime : 'all';
  var activeTime = fTime.value;

  // 3. Basis nach Freund + Zeit
  var byTime = byFriend.filter(function (item) {
    return matchesTimeFilter(item, activeTime, now);
  });

  // Anbieter-Dropdown aus Freund + Zeit
  var locSet = {};
  byTime.forEach(function (item) {
    if (item.location) locSet[item.location] = true;
  });
  var availLocs = Object.keys(locSet).sort(function (a, b) { return a.localeCompare(b, 'de'); });
  fLoc.innerHTML = '<option value="all">Alle Anbieter</option>' + availLocs.map(function (l) {
    return '<option value="' + escapeHtml(l) + '">' + escapeHtml(l) + '</option>';
  }).join('');
  fLoc.value = availLocs.indexOf(prevLoc) !== -1 ? prevLoc : 'all';

  // 4. Spiele-Dropdown aus Freund + Zeit + Anbieter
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

function getFilteredFriendsEntries() {
  var pool = getAcceptedFriendsPool();
  var fFriend = (document.getElementById('friendsFriendFilter') && document.getElementById('friendsFriendFilter').value) || 'all';
  var fTime = (document.getElementById('friendsTimeFilter') && document.getElementById('friendsTimeFilter').value) || 'all';
  var fLoc = (document.getElementById('friendsLocationFilter') && document.getElementById('friendsLocationFilter').value) || 'all';
  var fGame = (document.getElementById('friendsGameFilter') && document.getElementById('friendsGameFilter').value) || 'all';
  var now = new Date();

  return getEntriesForSelection(pool, fFriend).filter(function (item) {
    if (!matchesTimeFilter(item, fTime, now)) return false;
    if (fLoc !== 'all' && item.location !== fLoc) return false;
    if (fGame !== 'all') {
      var cleanGame = String(item.note || '').replace(/\s*\(Split\)$/i, '').trim();
      if (cleanGame !== fGame) return false;
    }
    return true;
  });
}

function syncFriendsFilterVisuals(filteredCount) {
  var fFriend = document.getElementById('friendsFriendFilter');
  var fTime = document.getElementById('friendsTimeFilter');
  var fLoc = document.getElementById('friendsLocationFilter');
  var fGame = document.getElementById('friendsGameFilter');
  var resetBtn = document.getElementById('resetFriendsFiltersBtn');
  var bar = document.getElementById('friendsActiveFilterBar');
  var summaryEl = document.getElementById('friendsActiveFilterSummary');
  var countEl = document.getElementById('friendsActiveFilterCount');

  var activeParts = [];
  [fFriend, fTime, fLoc, fGame].forEach(function (sel) {
    if (!sel) return;
    sel.classList.remove('active-emerald', 'border-emerald-500/60');
    if (sel.value !== 'all' && sel.selectedOptions && sel.selectedOptions[0]) {
      activeParts.push(sel.selectedOptions[0].textContent);
    }
  });
  if (resetBtn) {
    resetBtn.classList.remove('active-emerald', 'border-emerald-500/50', 'bg-emerald-500/15', 'text-emerald-300');
  }
  var hasAny = activeParts.length > 0;
  if (bar) {
    bar.classList.toggle('hidden', !hasAny);
    bar.classList.toggle('flex', hasAny);
    if (hasAny) {
      if (summaryEl) summaryEl.textContent = 'Aktiv: ' + activeParts.join(' · ');
      if (countEl) countEl.textContent = filteredCount + (filteredCount === 1 ? ' Treffer' : ' Treffer');
    }
  }
}

['friendsFriendFilter', 'friendsTimeFilter', 'friendsLocationFilter'].forEach(function (id) {
  var el = document.getElementById(id);
  if (el) {
    el.addEventListener('change', function () {
      syncFriendsDependentFilters();
      renderFriendsTab();
    });
  }
});
var fGameEl = document.getElementById('friendsGameFilter');
if (fGameEl) fGameEl.addEventListener('change', renderFriendsTab);

var resetFriendsBtn = document.getElementById('resetFriendsFiltersBtn');
if (resetFriendsBtn) {
  resetFriendsBtn.addEventListener('click', function () {
    var fFriend = document.getElementById('friendsFriendFilter');
    var fTime = document.getElementById('friendsTimeFilter');
    var fLoc = document.getElementById('friendsLocationFilter');
    var fGame = document.getElementById('friendsGameFilter');
    if (fFriend) fFriend.value = 'all';
    if (fTime) fTime.value = 'all';
    if (fLoc) fLoc.value = 'all';
    if (fGame) fGame.value = 'all';
    syncFriendsDependentFilters();
    renderFriendsTab();
    showToast('Filter zurückgesetzt');
  });
}

export function renderFriendsTab() {
  var uid = state.currentUser ? state.currentUser.id : '';
  var incoming = state.friendships.filter(function (f) { return f.addressee_id === uid && f.status === 'pending'; });
  var outgoing = state.friendships.filter(function (f) { return f.requester_id === uid && f.status === 'pending'; });
  var accepted = state.friendships.filter(function (f) { return f.status === 'accepted'; });

  var badgeDesk = document.getElementById('friendRequestBadgeDesktop');
  var badgeMob = document.getElementById('friendRequestBadgeMobile');
  var badgeMobBtn = document.getElementById('friendRequestBadgeMobileBtn');
  if (incoming.length > 0) {
    if (badgeDesk) {
      badgeDesk.textContent = String(incoming.length);
      badgeDesk.classList.remove('hidden');
    }
    if (badgeMob) badgeMob.classList.remove('hidden');
    if (badgeMobBtn) {
      badgeMobBtn.textContent = String(incoming.length);
      badgeMobBtn.classList.remove('hidden');
    }
  } else {
    if (badgeDesk) badgeDesk.classList.add('hidden');
    if (badgeMob) badgeMob.classList.add('hidden');
    if (badgeMobBtn) badgeMobBtn.classList.add('hidden');
  }

  var reqCard = document.getElementById('friendRequestsCard');
  var reqList = document.getElementById('friendRequestsList');
  if (incoming.length || outgoing.length) {
    reqCard.classList.remove('hidden');
    var html = '';
    incoming.forEach(function (f) {
      var p = state.friendProfilesMap[f.requester_id] || {};
      html += '<div class="flex items-center justify-between gap-3 py-2.5 text-xs">' +
        '<div><span class="font-semibold text-zinc-100">' + escapeHtml(p.display_name || 'User') + '</span> <span class="font-mono text-[10px] text-zinc-500">' + escapeHtml(p.friend_code || '') + '</span> <span class="ml-1 text-emerald-400">· Eingehend</span></div>' +
        '<div class="flex gap-2">' +
          '<button type="button" data-accept-friend="' + f.id + '" class="accept-friend rounded-lg border border-emerald-500 bg-emerald-500/20 px-3 py-1 font-semibold text-emerald-300 hover:bg-emerald-500/30">Annehmen</button>' +
          '<button type="button" data-decline-friend="' + f.id + '" class="decline-friend rounded-lg border border-zinc-700 bg-[#0a0a0c] px-3 py-1 text-zinc-400 hover:text-rose-300">Ablehnen</button>' +
        '</div>' +
      '</div>';
    });
    outgoing.forEach(function (f) {
      var p = state.friendProfilesMap[f.addressee_id] || {};
      html += '<div class="flex items-center justify-between gap-3 py-2.5 text-xs">' +
        '<div><span class="font-semibold text-zinc-200">' + escapeHtml(p.display_name || 'User') + '</span> <span class="font-mono text-[10px] text-zinc-500">' + escapeHtml(p.friend_code || '') + '</span> <span class="ml-1 text-zinc-500">· Ausstehend</span></div>' +
        '<button type="button" data-cancel-friend="' + f.id + '" class="cancel-friend rounded-lg border border-zinc-800 bg-[#0a0a0c] px-2.5 py-1 text-[11px] text-zinc-400 hover:text-rose-300">Zurückziehen</button>' +
      '</div>';
    });
    reqList.innerHTML = html;
  } else {
    reqCard.classList.add('hidden');
  }

  // Befreundete Accounts im Verwalten-Tab auflisten (Variante 1: Inset-Cards + Avatar + Code-Chip)
  var manageFriendsListEl = document.getElementById('manageFriendsList');
  var manageFriendsBadgeEl = document.getElementById('manageFriendsCountBadge');
  if (manageFriendsBadgeEl) {
    manageFriendsBadgeEl.textContent = accepted.length + (accepted.length === 1 ? ' Freund' : ' Freunde');
  }
  if (manageFriendsListEl) {
    if (!accepted.length) {
      manageFriendsListEl.innerHTML = '<div class="rounded-xl border border-zinc-800/80 bg-[#0a0a0c]/75 p-4 text-center text-xs text-zinc-500">Noch keine bestätigten Freunde.</div>';
    } else {
      var nowMs = Date.now();
      manageFriendsListEl.innerHTML = accepted.map(function (f) {
        var peerId = f.requester_id === uid ? f.addressee_id : f.requester_id;
        var p = state.friendProfilesMap[peerId] || { display_name: 'Freund', friend_code: '' };
        var rawName = (p.display_name || 'Freund').trim();
        var initials = rawName.slice(0, 2).toUpperCase();

        var sharedTripIds = {};
        (state.userGroups || []).forEach(function (g) {
          var mIds = state.groupMembersMap[g.id] || [];
          if (mIds.indexOf(uid) !== -1 && mIds.indexOf(peerId) !== -1) {
            sharedTripIds[g.id] = true;
          }
        });
        var tripCount = Object.keys(sharedTripIds).length;

        var peerItems = state.friendEntries.filter(function (x) { return x.userId === peerId && isPrivateOrCompletedTripEntry(x); });
        var latestTs = 0;
        peerItems.forEach(function (x) {
          var t = new Date(x.timestamp).getTime();
          if (!isNaN(t) && t > latestTs) latestTs = t;
        });

        var lastActiveText = 'noch keine Aktivität';
        var isRecent = false;
        if (latestTs > 0) {
          var diffDays = Math.floor((nowMs - latestTs) / 86400000);
          isRecent = diffDays <= 2;
          if (diffDays <= 0) lastActiveText = 'heute';
          else if (diffDays === 1) lastActiveText = 'gestern';
          else lastActiveText = 'vor ' + diffDays + ' Tagen';
        }

        var dotCls = isRecent ? 'bg-emerald-400' : 'bg-zinc-600';
        var tripLabel = tripCount + (tripCount === 1 ? ' Trip' : ' Trips');

        return '<div class="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-[#0a0a0c]/80 px-3.5 py-3 transition-colors hover:border-zinc-700">' +
          '<div class="flex min-w-0 items-center gap-3">' +
            '<div class="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-zinc-800 bg-[#111115] text-xs font-semibold text-zinc-200">' +
              '<span>' + escapeHtml(initials) + '</span>' +
              '<span class="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-[#0a0a0c] ' + dotCls + '"></span>' +
            '</div>' +
            '<div class="min-w-0">' +
              '<div class="flex flex-wrap items-center gap-2">' +
                '<span class="truncate text-sm font-semibold text-zinc-100">' + escapeHtml(rawName) + '</span>' +
                (p.friend_code
                  ? '<button type="button" data-copy-code="' + escapeHtml(p.friend_code) + '" title="Code kopieren" class="copy-friend-code inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-[#111115] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 hover:border-emerald-500/40 hover:text-emerald-300">' +
                      '<span>' + escapeHtml(p.friend_code) + '</span>' +
                      '<svg xmlns="http://www.w3.org/2000/svg" class="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>' +
                    '</button>'
                  : '') +
              '</div>' +
              '<p class="mt-0.5 text-[11px] text-zinc-500">' + tripLabel + ' · Zuletzt aktiv: ' + escapeHtml(lastActiveText) + '</p>' +
            '</div>' +
          '</div>' +
          '<button type="button" data-remove-friend="' + escapeHtml(f.id) + '" data-remove-name="' + escapeHtml(rawName) + '" class="remove-friend shrink-0 rounded-xl border border-zinc-800 bg-[#111115] px-3 py-1.5 text-xs font-medium text-zinc-400 hover:border-rose-500/50 hover:bg-rose-500/10 hover:text-rose-300">Entfernen</button>' +
        '</div>';
      }).join('');
    }
  }

  syncFriendsDependentFilters();
  var pool = getAcceptedFriendsPool();
  renderHiddenFriends(pool.hiddenIds);
  var allAcceptedEntries = getFilteredFriendsEntries();
  syncFriendsFilterVisuals(allAcceptedEntries.length);

  var selectedFriendId = (document.getElementById('friendsFriendFilter') && document.getElementById('friendsFriendFilter').value) || 'all';
  var visibleAccepted = accepted.filter(function (f) {
    var peerId = f.requester_id === uid ? f.addressee_id : f.requester_id;
    return pool.acceptedIds.indexOf(peerId) !== -1 && (selectedFriendId === 'all' || peerId === selectedFriendId);
  });

  var fDep = 0, fRes = 0, fBase = 0, fHasRes = false;
  allAcceptedEntries.forEach(function (x) {
    fDep += Number(x.amount) || 0;
    if (x.result !== null && x.result !== undefined) {
      fHasRes = true;
      fRes += Number(x.result) || 0;
      fBase += Number(x.amount) || 0;
    }
  });
  animateNumber(document.getElementById('statFriendsDeposit'), fDep, false);
  document.getElementById('statFriendsCount').textContent = allAcceptedEntries.length + (allAcceptedEntries.length === 1 ? ' Eintrag' : ' Einträge');
  animateNumber(document.getElementById('statFriendsResults'), fRes, false);
  var fBanner = document.getElementById('statFriendsResultsBanner');
  if (fHasRes) {
    fBanner.classList.remove('hidden');
    var fNet = fRes - fBase;
    var fNetEl = document.getElementById('statFriendsResultsNet');
    fNetEl.className = 'mt-1 text-lg font-semibold tabular-nums ' + (fNet >= 0 ? 'text-emerald-300' : 'text-rose-300');
    animateNumber(fNetEl, fNet, true);
    animateNumber(document.getElementById('statFriendsResultsBase'), fBase, false);
  } else {
    fBanner.classList.add('hidden');
  }
  renderTrendSvg('friendsTrendChart', 'friendsChartBadge', allAcceptedEntries);

  document.getElementById('friendsCountBadge').textContent = visibleAccepted.length + (visibleAccepted.length === 1 ? ' Freund' : ' Freunde');
  var listEl = document.getElementById('friendsStatsList');
  if (!accepted.length) {
    listEl.innerHTML = '<div class="p-6 text-center text-xs text-zinc-500">Noch keine bestätigten Freunde. Nutze oben rechts das <strong>+</strong> für deinen Code oder zum Anfragen.</div>';
    return;
  }

  var friendRows = visibleAccepted.map(function (f) {
    var peerId = f.requester_id === uid ? f.addressee_id : f.requester_id;
    var prof = state.friendProfilesMap[peerId] || { id: peerId, display_name: 'Freund', friend_code: '' };
    var items = allAcceptedEntries.filter(function (x) { return x.userId === peerId; });
    var dep = 0, res = 0, base = 0;
    items.forEach(function (x) {
      dep += Number(x.amount) || 0;
      if (x.result !== null && x.result !== undefined) {
        res += Number(x.result) || 0;
        base += Number(x.amount) || 0;
      }
    });
    return { peerId: peerId, isMe: false, prof: prof, items: items, dep: dep, res: res, net: res - base };
  });

  // Dich selbst nur bei "Alle Freunde" in der Rangliste mitführen
  if (state.currentUser && selectedFriendId === 'all') {
    var myItems = allAcceptedEntries.filter(function (x) { return x.userId === uid; });
    var myDep = 0, myRes = 0, myBase = 0;
    myItems.forEach(function (x) {
      myDep += Number(x.amount) || 0;
      if (x.result !== null && x.result !== undefined) {
        myRes += Number(x.result) || 0;
        myBase += Number(x.amount) || 0;
      }
    });
    friendRows.push({
      peerId: '__ME__',
      isMe: true,
      prof: {
        id: state.currentUser.id,
        display_name: (state.myProfile && state.myProfile.display_name) || 'Du',
        friend_code: (state.myProfile && state.myProfile.friend_code) || ''
      },
      items: myItems,
      dep: myDep,
      res: myRes,
      net: myRes - myBase
    });
  }

  // Nach Netto Profit/Verlust sortieren
  friendRows.sort(function (a, b) { return b.net - a.net; });

  var depLabel = currentLang === 'en' ? 'Deposits' : 'Einzahlungen';
  var resLabel = currentLang === 'en' ? 'Payouts' : 'Auszahlungen';
  var entLabel = currentLang === 'en' ? 'entries' : 'Einträge';

  listEl.innerHTML = friendRows.map(function (r, idx) {
    var cls = r.net >= 0 ? 'text-emerald-300' : 'text-rose-300';

    // Dezente Gold / Silber / Bronze Hinterlegung für Platz 1–3
    var rankBg = 'hover:bg-zinc-800/50';
    var rankNumCls = 'text-zinc-500';
    if (idx === 0) {
      rankBg = 'rank-gold';
      rankNumCls = 'text-amber-300';
    } else if (idx === 1) {
      rankBg = 'rank-silver';
      rankNumCls = 'text-slate-100';
    } else if (idx === 2) {
      rankBg = 'rank-bronze';
      rankNumCls = 'text-orange-400/90';
    }

    // Grüner Punkt für dich selbst
    var meDot = r.isMe
      ? '<span class="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]" title="' + (currentLang === 'en' ? 'You' : 'Du') + '"></span>'
      : '';

    // Zwei Knöpfe nebeneinander: Das Auge öffnet so nie die Details
    return (
      '<div class="flex items-center pr-1 transition-colors ' + rankBg + '">' +
      '<button type="button" data-friend-stats="' + escapeHtml(r.peerId) + '" class="friend-stat-row flex min-w-0 flex-1 items-center justify-between gap-3 py-3.5 pl-4 pr-1 text-left">' +
        '<div class="flex min-w-0 items-center gap-3">' +
          '<span class="w-5 text-xs font-semibold ' + rankNumCls + '">' + (idx + 1) + '.</span>' +
          '<div class="min-w-0">' +
            '<div class="flex items-center gap-2">' +
              meDot +
              '<span class="truncate text-sm font-semibold text-zinc-100">' + escapeHtml(r.prof.display_name || 'Freund') + '</span>' +
              '<span class="rounded-md border border-zinc-800/80 bg-[#0a0a0c]/80 px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">' + escapeHtml(r.prof.friend_code || '') + '</span>' +
            '</div>' +
            '<p class="mt-0.5 text-[11px] text-zinc-500">' + depLabel + ': ' + formatEur(r.dep) + ' · ' + resLabel + ': ' + formatEur(r.res) + ' · ' + r.items.length + ' ' + entLabel + '</p>' +
          '</div>' +
        '</div>' +
        '<span class="shrink-0 text-sm font-semibold tabular-nums ' + cls + '">' + formatSignedEur(r.net) + '</span>' +
      '</button>' +
      (r.isMe ? '<span class="w-11 shrink-0"></span>' : eyeButton(r.peerId, r.prof.display_name || 'Freund', false)) +
      '</div>'
    );
  }).join('');
}

document.getElementById('friendRequestsList').addEventListener('click', async function (e) {
  var acc = e.target.closest('.accept-friend');
  if (acc) {
    await sb.from('friendships').update({ status: 'accepted', updated_at: new Date().toISOString() }).eq('id', acc.getAttribute('data-accept-friend'));
    await loadAllData();
    showToast('Freundschaft angenommen');
    return;
  }
  var dec = e.target.closest('.decline-friend');
  if (dec) {
    await sb.from('friendships').delete().eq('id', dec.getAttribute('data-decline-friend'));
    await loadAllData();
    showToast('Anfrage abgelehnt', true);
    return;
  }
  var can = e.target.closest('.cancel-friend');
  if (can) {
    await sb.from('friendships').delete().eq('id', can.getAttribute('data-cancel-friend'));
    await loadAllData();
    showToast('Anfrage zurückgezogen', true);
  }
});

var manageFriendsListClickEl = document.getElementById('manageFriendsList');
if (manageFriendsListClickEl) {
  manageFriendsListClickEl.addEventListener('click', async function (e) {
    var copyBtn = e.target.closest('.copy-friend-code');
    if (copyBtn) {
      var code = copyBtn.getAttribute('data-copy-code') || '';
      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(code);
        }
        showToast('Code kopiert: ' + code);
      } catch (err) {
        showToast('Kopieren nicht möglich', true);
      }
      return;
    }
    var btn = e.target.closest('.remove-friend');
    if (!btn) return;
    var friendshipId = btn.getAttribute('data-remove-friend');
    var name = btn.getAttribute('data-remove-name') || 'Freund';
    openConfirm('Freund entfernen?', name + ' wird aus deiner Freundesliste entfernt.', async function () {
      var del = await sb.from('friendships').delete().eq('id', friendshipId);
      if (del.error) { showToast('Fehler: ' + del.error.message, true); return; }
      await loadAllData();
      showToast('Freund entfernt', true);
    });
  });
}


document.getElementById('hiddenFriendsList').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-show-friend]');
  if (btn) setFriendHidden(btn.getAttribute('data-show-friend'), false);
});

document.getElementById('friendsStatsList').addEventListener('click', function (e) {
  var eye = e.target.closest('[data-hide-friend]');
  if (eye) { setFriendHidden(eye.getAttribute('data-hide-friend'), true); return; }
  var row = e.target.closest('.friend-stat-row');
  if (!row) return;
  var peerId = row.getAttribute('data-friend-stats');
  if (peerId === '__ME__') {
    var myName = (state.myProfile && state.myProfile.display_name) || (currentLang === 'en' ? 'You' : 'Du');
    var myCode = (state.myProfile && state.myProfile.friend_code) || '';
    openStatsModal(myName, (currentLang === 'en' ? 'You' : 'Du') + (myCode ? ' · ' + myCode : ''), state.entries.filter(isPrivateOrCompletedTripEntry));
    return;
  }
  var prof = state.friendProfilesMap[peerId] || { display_name: 'Freund' };
  var items = state.friendEntries.filter(function (x) { return x.userId === peerId && isPrivateOrCompletedTripEntry(x); });
  openStatsModal(prof.display_name || 'Freund', (currentLang === 'en' ? 'Friend' : 'Freund') + ' · ' + (prof.friend_code || ''), items);
});
