// Casino-Trips (in der Datenbank: groups und group_members)

import { renderTrendSvg } from './chart.js';
import { formatEur, formatSignedEur, animateNumber, getCurrencySymbol } from './i18n.js';
import { state } from './state.js';
import { sb } from './supabase.js';
import { openConfirm } from './ui.js';
import { roundCents, formatDateTime, escapeHtml, showToast } from './utils.js';

// Diese beiden Funktionen kommen aus main.js und werden beim Start übergeben
let loadAllData, switchTab, onGroupsLoaded;
export function initGroups(deps) {
  loadAllData = deps.loadAllData;
  switchTab = deps.switchTab;
  onGroupsLoaded = deps.onGroupsLoaded;
}

var groupPendingInvitesMap = {}; // { groupId: [user_id, ...] } nur 'pending'
var activeGroupEntryAction = 'game_entry'; // 'reload' | 'final_cash_out' | 'sub_session' | 'game_entry'
var selectedInviteFriendIds = [];
var tripExpenses = []; // Getränke, Essen usw. aller sichtbaren Trips
var editExpenseId = null;

function expensesOf(gid, userId) {
  return tripExpenses.filter(function (x) { return x.group_id === gid && x.user_id === userId; });
}

// Für die Budget-Rechnung ist eine Ausgabe Geld, das weg ist
function expensesAsRounds(list) {
  return list.map(function (x) { return { amount: Number(x.amount), result: 0, timestamp: x.created_at }; });
}

export async function loadGroups() {
  if (!state.currentUser) return;
  var uid = state.currentUser.id;
  var gRes = await sb.from('groups').select('*').order('created_at', { ascending: false });
  state.userGroups = gRes.data || [];
  var mRes = await sb.from('group_members').select('*');
  var xRes = await sb.from('trip_expenses').select('*');
  if (xRes.error) console.error(xRes.error); else tripExpenses = xRes.data || [];
  state.groupMembersMap = {};
  state.groupMemberRowsMap = {};
  groupPendingInvitesMap = {};
  state.myPendingGroupInvites = [];
  (mRes.data || []).forEach(function (m) {
    var st = m.status || 'accepted';
    if (st === 'pending') {
      if (!groupPendingInvitesMap[m.group_id]) groupPendingInvitesMap[m.group_id] = [];
      groupPendingInvitesMap[m.group_id].push(m.user_id);
      if (m.user_id === uid) state.myPendingGroupInvites.push(m);
    } else {
      if (!state.groupMembersMap[m.group_id]) state.groupMembersMap[m.group_id] = [];
      state.groupMembersMap[m.group_id].push(m.user_id);
      if (!state.groupMemberRowsMap[m.group_id]) state.groupMemberRowsMap[m.group_id] = [];
      state.groupMemberRowsMap[m.group_id].push(m);
    }
  });
  // Namen von Trip-Mitgliedern nachladen, mit denen man nicht befreundet ist
  var missingIds = Array.from(new Set((mRes.data || []).map(function (m) { return m.user_id; })))
    .filter(function (id) { return id !== uid && !state.friendProfilesMap[id]; });
  if (missingIds.length) {
    var profRes = await sb.from('profiles').select('id, display_name, friend_code').in('id', missingIds);
    (profRes.data || []).forEach(function (p) { state.friendProfilesMap[p.id] = p; });
  }
  document.getElementById('groupInviteBadgeMobile').classList.toggle('hidden', state.myPendingGroupInvites.length === 0);
  var grpBadgeDesk = document.getElementById('groupInviteBadgeDesktop');
  if (grpBadgeDesk) {
    if (state.myPendingGroupInvites.length > 0) {
      grpBadgeDesk.textContent = String(state.myPendingGroupInvites.length);
      grpBadgeDesk.classList.remove('hidden');
    } else {
      grpBadgeDesk.classList.add('hidden');
    }
  }
  // Bei einem Ladefehler bleibt der Trip-Knopf, wie er ist
  if (onGroupsLoaded && !gRes.error) onGroupsLoaded(openTrips());
}



document.getElementById('openGroupsManageBtn').addEventListener('click', function () { switchTab('groups-manage'); });
document.getElementById('openGroupsManageBtnMobile').addEventListener('click', function () { switchTab('groups-manage'); });
document.getElementById('backToGroupsOverviewBtn').addEventListener('click', function () { switchTab('groups'); });
document.getElementById('backFromGroupDetailBtn').addEventListener('click', function () { switchTab('groups'); });

function renderCreateGroupFriends() {
  var uid = state.currentUser ? state.currentUser.id : '';
  var accepted = state.friendships.filter(function (f) { return f.status === 'accepted'; });
  var container = document.getElementById('createGroupFriendsChips');
  if (!accepted.length) {
    container.innerHTML = '<p class="text-xs text-zinc-500">Noch keine bestätigten Freunde zum Einladen vorhanden.</p>';
    return;
  }
  container.innerHTML = accepted.map(function (f) {
    var peerId = f.requester_id === uid ? f.addressee_id : f.requester_id;
    var prof = state.friendProfilesMap[peerId] || { display_name: 'Freund' };
    var active = selectedInviteFriendIds.indexOf(peerId) !== -1;
    return '<button type="button" data-invite-id="' + escapeHtml(peerId) + '" class="invite-friend-chip rounded-full border px-3.5 py-1.5 text-xs font-semibold ' +
      (active ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-300 hover:border-zinc-600') + '">' +
      escapeHtml(prof.display_name || 'Freund') + '</button>';
  }).join('');
}



document.getElementById('cgModeChoices').addEventListener('click', function (e) {
  var btn = e.target.closest('.cg-mode-btn');
  if (!btn) return;
  var mode = btn.getAttribute('data-cg-mode');
  document.getElementById('cgModeInput').value = mode;
  document.querySelectorAll('.cg-mode-btn').forEach(function (b) {
    b.classList.toggle('active-emerald', b.getAttribute('data-cg-mode') === mode);
  });
});

var cgModeChoices = document.getElementById('cgModeChoices');
if (cgModeChoices) {
  cgModeChoices.addEventListener('click', function (e) {
    var btn = e.target.closest('.cg-mode-btn');
    if (!btn) return;
    var mode = btn.getAttribute('data-cg-mode') || 'trip_total';
    var modeInput = document.getElementById('cgModeInput');
    if (modeInput) modeInput.value = mode;
    cgModeChoices.querySelectorAll('.cg-mode-btn').forEach(function (b) {
b.classList.toggle('active-emerald', b === btn);
    });
  });
}

var createGroupForm = document.getElementById('createGroupForm');
if (createGroupForm) {
  createGroupForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (!state.currentUser) { showToast('Nicht eingeloggt', true); return; }

    var nameInp = document.getElementById('newGroupNameInput');
    var gName = (nameInp && nameInp.value || '').trim();
    if (!gName) { showToast('Bitte Trip-Namen eingeben', true); return; }

    var startDate = (document.getElementById('newGroupStartInput') && document.getElementById('newGroupStartInput').value) || null;
    var endDate = (document.getElementById('newGroupEndInput') && document.getElementById('newGroupEndInput').value) || null;
    var myMode = (document.getElementById('cgModeInput') && document.getElementById('cgModeInput').value) || 'trip_total';
    var myBudget = parseFloat(document.getElementById('cgPlannedBudgetInput') && document.getElementById('cgPlannedBudgetInput').value) || 0;

    if (!(myBudget > 0)) { showToast('Bitte dein geplantes Budget eingeben', true); return; }

    var submitBtn = document.getElementById('createGroupSubmitBtn');
    if (submitBtn) submitBtn.disabled = true;

    try {
var gIns = await sb.from('groups').insert({
  name: gName,
  owner_id: state.currentUser.id,
  start_date: startDate,
  end_date: endDate
}).select().single();

if (gIns.error || !gIns.data) throw gIns.error || new Error('Keine Gruppe zurückgegeben');
var gid = gIns.data.id;

var gmIns = await sb.from('group_members').insert([{
  group_id: gid,
  user_id: state.currentUser.id,
  role: 'owner',
  status: 'accepted',
  tracking_mode: myMode,
  planned_budget: roundCents(myBudget)
}]);
if (gmIns.error) throw gmIns.error;

nameInp.value = '';
await loadGroups();
state.activeGroupId = gid;
switchTab('group-detail');
showToast('Casino Trip erstellt');
    } catch (err) {
console.error('createGroupForm error:', err);
showToast('Fehler beim Erstellen: ' + (err && err.message ? err.message : 'unbekannt'), true);
    } finally {
if (submitBtn) submitBtn.disabled = false;
    }
  });
}

export async function renderGroupsList() {
  await loadGroups();
  var uid = state.currentUser ? state.currentUser.id : '';

  // Offene Einladungen anzeigen
  var invCard = document.getElementById('groupInvitesCard');
  var invList = document.getElementById('groupInvitesList');
  if (invCard && invList) {
    if (state.myPendingGroupInvites.length > 0) {
      invCard.classList.remove('hidden');
      invList.innerHTML = state.myPendingGroupInvites.map(function (inv) {
        var g = state.userGroups.find(function (x) { return x.id === inv.group_id; });
        var gName = g ? g.name : 'Gruppe';
        return '<div class="flex items-center justify-between gap-3 py-2.5 text-xs">' +
          '<div><span class="font-semibold text-zinc-100">' + escapeHtml(gName) + '</span> <span class="ml-1 text-emerald-400">· Einladung</span></div>' +
          '<div class="flex gap-2">' +
            '<button type="button" data-accept-group="' + escapeHtml(inv.id) + '" class="accept-group rounded-lg border border-emerald-500 bg-emerald-500/20 px-3 py-1 font-semibold text-emerald-300 hover:bg-emerald-500/30">Annehmen</button>' +
            '<button type="button" data-decline-group="' + escapeHtml(inv.id) + '" class="decline-group rounded-lg border border-zinc-700 bg-[#0a0a0c] px-3 py-1 text-zinc-400 hover:text-rose-300">Ablehnen</button>' +
          '</div>' +
        '</div>';
      }).join('');
    } else {
      invCard.classList.add('hidden');
    }
  }

  // Nur Gruppen anzeigen, denen man bereits beigetreten ist (oder die man besitzt)
  var joinedGroups = state.userGroups.filter(function (g) {
    var isOwner = g.owner_id === uid;
    var isAcceptedMember = (state.groupMembersMap[g.id] || []).indexOf(uid) !== -1;
    return isOwner || isAcceptedMember;
  });

  var container = document.getElementById('groupsSelectionList');
  if (!joinedGroups.length) {
    container.innerHTML = '<div class="col-span-full rounded-2xl border border-zinc-800 bg-[#111115]/95 p-6 text-center text-xs text-zinc-500">Noch keine Casino Trips vorhanden. Erstelle deinen ersten Trip über den Plus-Knopf.</div>';
    return;
  }
  var renderCard = function (g) {
    var mCount = (state.groupMembersMap[g.id] || []).length;
    return '<button type="button" data-open-group="' + escapeHtml(g.id) + '" class="open-group-card flex flex-col items-start justify-between gap-2 rounded-2xl border border-zinc-800 bg-[#111115]/95 p-4 text-left transition-colors hover:border-emerald-500/50 hover:bg-zinc-900/90">' +
      '<div class="flex w-full items-center justify-between gap-2">' +
        '<span class="truncate text-sm font-semibold text-zinc-100">' + escapeHtml(g.name) + '</span>' +
        '<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 shrink-0 text-zinc-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>' +
      '</div>' +
      '<span class="rounded-full border border-zinc-800 bg-[#0a0a0c] px-2.5 py-0.5 text-[11px] font-medium text-zinc-400">' + mCount + (mCount === 1 ? ' Mitglied' : ' Mitglieder') + '</span>' +
    '</button>';
  };
  var activeTrips = joinedGroups.filter(function (g) { return g.status !== 'closed'; });
  var pastTrips = joinedGroups.filter(function (g) { return g.status === 'closed'; });
  container.innerHTML = activeTrips.map(renderCard).join('') +
    (pastTrips.length
      ? '<h3 class="col-span-full mt-4 text-xs font-semibold uppercase tracking-wide text-zinc-500">Vergangene Trips</h3>' + pastTrips.map(renderCard).join('')
      : '');
}

var groupInvitesListEl = document.getElementById('groupInvitesList');
if (groupInvitesListEl) {
  groupInvitesListEl.addEventListener('click', async function (e) {
    var acc = e.target.closest('.accept-group');
    if (acc) {
      var invId = acc.getAttribute('data-accept-group');
      var invRow = state.myPendingGroupInvites.find(function (x) { return x.id === invId; });
      await sb.from('group_members').update({ status: 'accepted' }).eq('id', invId);
      await loadGroups();
      if (invRow && invRow.group_id) {
        state.activeGroupId = invRow.group_id;
        switchTab('group-detail');
        // Direkt Modus & eigenes Budget abfragen
        syncGmModeBtns('trip_total');
        gmPlannedBudgetInput.value = '';
        groupModeModal.classList.remove('hidden');
        groupModeModal.classList.add('flex');
      } else {
        await renderGroupsList();
      }
      showToast('Einladung angenommen – bitte Budget eintragen');
      return;
    }
    var dec = e.target.closest('.decline-group');
    if (dec) {
      await sb.from('group_members').delete().eq('id', dec.getAttribute('data-decline-group'));
      await renderGroupsList();
      showToast('Einladung abgelehnt', true);
    }
  });
}

document.getElementById('groupsSelectionList').addEventListener('click', function (e) {
  var card = e.target.closest('.open-group-card');
  if (!card) return;
  state.activeGroupId = card.getAttribute('data-open-group');
  switchTab('group-detail');
});

export function renderGroupDetail(gid) {
  var g = state.userGroups.find(function (x) { return x.id === gid; });
  if (!g) { switchTab('groups'); return; }
  var memberIds = state.groupMembersMap[gid] || [];
  document.getElementById('groupDetailTitle').textContent = g.name;
  document.getElementById('groupDetailSubtitle').textContent = memberIds.length + (memberIds.length === 1 ? ' Mitglied' : ' Mitglieder');
  document.getElementById('singleGroupMembersBadge').textContent = memberIds.length + (memberIds.length === 1 ? ' Mitglied' : ' Mitglieder');

  var delBtn = document.getElementById('deleteGroupBtn');
  var invBtn = document.getElementById('toggleGroupInviteBtn');
  var isOwnerTop = state.currentUser && g.owner_id === state.currentUser.id;
  delBtn.classList.toggle('hidden', !isOwnerTop);
  if (invBtn) invBtn.classList.toggle('hidden', !isOwnerTop);

  var isClosed = g.status === 'closed';
  if (invBtn) invBtn.classList.toggle('hidden', !isOwnerTop || isClosed);
  var endTripBtn = document.getElementById('openEndTripModalBtn');
  if (endTripBtn) endTripBtn.classList.toggle('hidden', !isOwnerTop || isClosed);

  var allCombined = state.entries.concat(state.friendEntries).filter(function (x) {
    return memberIds.indexOf(x.userId) !== -1 && x.groupId === gid;
  });

  var rows = memberIds.map(function (mid) {
    var isMe = state.currentUser && mid === state.currentUser.id;
    var prof = isMe
      ? { display_name: (state.myProfile && state.myProfile.display_name) || 'Du', friend_code: (state.myProfile && state.myProfile.friend_code) || '' }
      : (state.friendProfilesMap[mid] || { display_name: 'Mitglied', friend_code: '' });
    var mRow = (state.groupMemberRowsMap[gid] || []).find(function (m) { return m.user_id === mid; });
    var items = allCombined.filter(function (x) { return x.userId === mid; });
    var st = calcMemberTripStats(mRow, items, expensesOf(gid, mid));
    return {
      userId: mid,
      isMe: isMe,
      prof: prof,
      items: items,
      dep: st.totalIn,
      res: st.totalOut,
      net: st.net,
      mode: st.mode,
      isOver: st.isOver,
      overBudget: st.overBudget,
      spent: st.spent
    };
  }).sort(function (a, b) { return b.net - a.net; });

  var gDep = rows.reduce(function (a, r) { return a + r.dep; }, 0);
  var gRes = rows.reduce(function (a, r) { return a + r.res; }, 0);
  animateNumber(document.getElementById('statSingleGroupDeposit'), gDep, false);
  document.getElementById('statSingleGroupCount').textContent = allCombined.length + (allCombined.length === 1 ? ' Eintrag' : ' Einträge');
  animateNumber(document.getElementById('statSingleGroupResults'), gRes, false);
  // Top-ups zählen zum Einsatz ihres Besuchs bzw. Spiels, sonst wäre der Verlauf zu hoch
  var chartItems = allCombined.filter(function (x) { return x.entryType !== 'reload'; }).map(function (x) {
    var topUps = allCombined.filter(function (y) { return y.parentId === x.id; })
      .reduce(function (a, y) { return a + (Number(y.amount) || 0); }, 0);
    return Object.assign({}, x, { amount: (Number(x.amount) || 0) + topUps });
  });
  renderTrendSvg('singleGroupTrendChart', 'singleGroupChartBadge', chartItems);

  document.getElementById('singleGroupLeaderboard').innerHTML = rows.map(function (r, idx) {
    var cls = r.net >= 0 ? 'text-emerald-300' : 'text-rose-300';
    var rankBg = 'hover:bg-zinc-800/50', rankNumCls = 'text-zinc-500';
    if (idx === 0) { rankBg = 'rank-gold'; rankNumCls = 'text-amber-300'; }
    else if (idx === 1) { rankBg = 'rank-silver'; rankNumCls = 'text-slate-100'; }
    else if (idx === 2) { rankBg = 'rank-bronze'; rankNumCls = 'text-orange-400/90'; }
    var meDot = r.isMe ? '<span class="h-2 w-2 shrink-0 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]"></span>' : '';
    var overTag = r.isOver ? ' · <span class="text-rose-300">Over +' + formatEur(r.overBudget) + '</span>' : '';
    return '<div class="flex w-full items-center justify-between gap-3 px-4 py-3.5 transition-colors ' + rankBg + '">' +
      '<div class="flex min-w-0 items-center gap-3">' +
        '<span class="w-5 text-xs font-semibold ' + rankNumCls + '">' + (idx + 1) + '.</span>' +
        '<div class="min-w-0">' +
          '<div class="flex items-center gap-2">' + meDot + '<span class="truncate text-sm font-semibold text-zinc-100">' + escapeHtml(r.prof.display_name) + '</span></div>' +
          '<p class="mt-0.5 text-[11px] text-zinc-500">Einsatz: ' + formatEur(r.dep) + ' · Raus: ' + formatEur(r.res) + (r.spent ? ' · Ausgaben: ' + formatEur(r.spent) : '') + overTag + '</p>' +
        '</div>' +
      '</div>' +
      '<span class="shrink-0 text-sm font-semibold tabular-nums ' + cls + '">' + formatSignedEur(r.net) + '</span>' +
    '</div>';
  }).join('');

  renderGroupMyTripControls(gid);
  renderGroupEntries(gid);
  renderGroupInviteModalList();
  if (state.activeTab === 'group-detail') openBudgetModalIfMissing(gid);
}

var groupInviteModal = document.getElementById('groupInviteModal');
var groupInviteLinkInput = document.getElementById('groupInviteLinkInput');
var copyGroupInviteLinkBtn = document.getElementById('copyGroupInviteLinkBtn');

function buildGroupInviteUrl(group) {
  if (!group || !group.invite_code) return '';
  var base = window.location.origin + window.location.pathname;
  return base + '?join=' + encodeURIComponent(group.invite_code);
}

function renderGroupInviteModalList() {
  var inviteChips = document.getElementById('groupDetailInviteChips');
  if (!inviteChips || !state.activeGroupId || !state.currentUser) return;
  var memberIds = state.groupMembersMap[state.activeGroupId] || [];
  var pendingIds = groupPendingInvitesMap[state.activeGroupId] || [];
  var uid = state.currentUser.id;

  // Einladungslink aktualisieren
  var activeGroup = state.userGroups.find(function (x) { return x.id === state.activeGroupId; });
  if (groupInviteLinkInput) {
    groupInviteLinkInput.value = buildGroupInviteUrl(activeGroup) || 'Link wird geladen…';
  }

  var availableFriends = state.friendships.filter(function (f) {
    if (f.status !== 'accepted') return false;
    var peerId = f.requester_id === uid ? f.addressee_id : f.requester_id;
    return memberIds.indexOf(peerId) === -1 && pendingIds.indexOf(peerId) === -1;
  });

  if (!availableFriends.length) {
    inviteChips.innerHTML = '<p class="rounded-xl border border-zinc-800 bg-[#0a0a0c] p-3 text-center text-xs text-zinc-500">Alle deine Freunde sind bereits in dieser Gruppe oder wurden bereits eingeladen.</p>';
    return;
  }

  inviteChips.innerHTML = availableFriends.map(function (f) {
    var peerId = f.requester_id === uid ? f.addressee_id : f.requester_id;
    var prof = state.friendProfilesMap[peerId] || { display_name: 'Freund', friend_code: '' };
    return (
      '<button type="button" data-add-member="' + escapeHtml(peerId) + '" class="add-member-chip flex w-full items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-[#0a0a0c] px-3.5 py-2.5 text-left text-xs font-semibold text-zinc-200 transition-colors hover:border-emerald-500/60 hover:bg-emerald-500/15 hover:text-emerald-300">' +
        '<span class="truncate">' + escapeHtml(prof.display_name || 'Freund') + '</span>' +
        '<span class="shrink-0 font-mono text-[10px] font-normal text-zinc-500">' + escapeHtml(prof.friend_code || '') + '</span>' +
      '</button>'
    );
  }).join('');
}

function openGroupInviteModal() {
  if (!groupInviteModal) return;
  renderGroupInviteModalList();
  groupInviteModal.classList.remove('hidden');
  groupInviteModal.classList.add('flex');
}

function closeGroupInviteModal() {
  if (!groupInviteModal) return;
  groupInviteModal.classList.add('hidden');
  groupInviteModal.classList.remove('flex');
}

var toggleGroupInviteBtn = document.getElementById('toggleGroupInviteBtn');
if (toggleGroupInviteBtn) toggleGroupInviteBtn.addEventListener('click', openGroupInviteModal);

var closeInviteTop = document.getElementById('closeGroupInviteModalBtn');
if (closeInviteTop) closeInviteTop.addEventListener('click', closeGroupInviteModal);

var closeInviteFoot = document.getElementById('closeGroupInviteModalFooterBtn');
if (closeInviteFoot) closeInviteFoot.addEventListener('click', closeGroupInviteModal);

if (groupInviteModal) {
  groupInviteModal.addEventListener('click', function (e) {
    if (e.target === groupInviteModal) closeGroupInviteModal();
  });
}

if (copyGroupInviteLinkBtn) {
  copyGroupInviteLinkBtn.addEventListener('click', async function () {
    var link = groupInviteLinkInput ? groupInviteLinkInput.value.trim() : '';
    if (!link || link.indexOf('?join=') === -1) {
      showToast('Kein Link verfügbar', true);
      return;
    }
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(link);
        showToast('Einladungslink kopiert');
        return;
      }
    } catch (err) {}
    try {
      if (groupInviteLinkInput) {
        groupInviteLinkInput.select();
        document.execCommand('copy');
        showToast('Einladungslink kopiert');
      }
    } catch (err2) {
      showToast('Bitte Link manuell kopieren', true);
    }
  });
}

document.getElementById('groupDetailInviteChips').addEventListener('click', async function (e) {
  var btn = e.target.closest('.add-member-chip');
  if (!btn || !state.activeGroupId) return;
  var fid = btn.getAttribute('data-add-member');
  var res = await sb.from('group_members').insert({
    group_id: state.activeGroupId,
    user_id: fid,
    role: 'member',
    status: 'pending'
  });
  if (res.error) {
    console.error('add member error:', res.error);
    showToast('Fehler beim Einladen: ' + res.error.message, true);
    return;
  }
  await loadGroups();
  renderGroupDetail(state.activeGroupId);
  showToast('Einladung gesendet');
});

document.getElementById('deleteGroupBtn').addEventListener('click', function () {
  var gid = state.activeGroupId;
  if (!gid) return;
  var warning = isTripClosed(gid)
    ? 'Der Trip wird mit allen Einträgen und Abschlussbilanzen gelöscht, auch aus dem Verlauf und den Statistiken aller Mitglieder.'
    : 'ACHTUNG: Der Trip läuft noch. ALLE Einträge aller Mitglieder werden dauerhaft gelöscht und zählen in keiner Statistik mehr.';
  openConfirm('Trip löschen?', warning, async function () {
    // select() zeigt, ob wirklich etwas gelöscht wurde
    var del = await sb.from('groups').delete().eq('id', gid).eq('owner_id', state.currentUser.id).select('id');
    if (del.error || !del.data.length) {
      console.error(del.error);
      showToast('Trip konnte nicht gelöscht werden', true);
      return;
    }
    state.activeGroupId = null;
    await loadAllData();
    switchTab('groups');
    showToast('Trip gelöscht', true);
  });
});

// B/C: Wie viel Geld musste höchstens aus der eigenen Tasche kommen?
// Auszahlungen früherer Besuche/Spiele werden zuerst wieder eingesetzt.
function calcPocketMoney(items) {
  var rounds = items.filter(function (x) { return !(x.entryType === 'reload' && x.parentId); })
    .sort(function (a, b) { return new Date(a.timestamp) - new Date(b.timestamp); });
  var balance = 0, peak = 0;
  rounds.forEach(function (round) {
    var stake = items.filter(function (x) { return x.parentId && x.parentId === round.id; })
      .reduce(function (a, x) { return a + (Number(x.amount) || 0); }, Number(round.amount) || 0);
    balance += stake;
    peak = Math.max(peak, balance);
    balance -= Number(round.result) || 0;
  });
  return roundCents(peak);
}

function calcMemberTripStats(mRow, mEntries, expenses) {
  var spent = roundCents((expenses || []).reduce(function (a, x) { return a + Number(x.amount); }, 0));
  var planned = Number(mRow && mRow.planned_budget) || 0;
  var mode = (mRow && mRow.tracking_mode) || 'trip_total';
  var reloads = 0, buyIn = 0, cashOut = 0;

  mEntries.forEach(function (e) {
    if (e.entryType === 'reload') reloads += Number(e.amount) || 0;
    else {
      buyIn += Number(e.amount) || 0;
      if (e.result !== null && e.result !== undefined) cashOut += Number(e.result) || 0;
    }
  });

  if (mode === 'trip_total') {
    var totalIn = Math.max(0, roundCents(planned + reloads - spent));
    var hasFinal = mRow && mRow.final_cash_out !== null && mRow.final_cash_out !== undefined;
    var finalOut = hasFinal ? Number(mRow.final_cash_out) : 0;
    return { mode: mode, planned: planned, totalIn: totalIn, totalOut: finalOut, net: hasFinal ? (finalOut - totalIn) : (0 - reloads), overBudget: reloads, isOver: reloads > 0, spent: spent, available: totalIn };
  }
  var totalInBC = buyIn + reloads;
  var overBC = planned > 0 ? Math.max(0, roundCents(calcPocketMoney(mEntries.concat(expensesAsRounds(expenses || []))) - planned)) : reloads;
  var availableBC = Math.max(0, roundCents(planned - (totalInBC - cashOut + spent)));
  return { mode: mode, planned: planned, totalIn: totalInBC, totalOut: cashOut, net: cashOut - totalInBC, overBudget: overBC, isOver: overBC > 0, spent: spent, available: availableBC };
}

function isTripClosed(gid) {
  var g = state.userGroups.find(function (x) { return x.id === gid; });
  return Boolean(g && g.status === 'closed');
}

// Methode darf nur gewechselt werden, solange noch nichts erfasst wurde
function hasTripData(gid) {
  var mRow = (state.groupMemberRowsMap[gid] || []).find(function (m) { return m.user_id === state.currentUser.id; });
  var hasCashout = mRow && mRow.final_cash_out !== null && mRow.final_cash_out !== undefined;
  return hasCashout || expensesOf(gid, state.currentUser.id).length > 0 ||
    state.entries.some(function (x) { return x.groupId === gid; });
}

// Der gerade laufende Besuch bzw. das laufende Spiel (noch ohne Auszahlung)
function getOpenItem(gid) {
  return state.entries.find(function (x) {
    return x.groupId === gid && x.entryType !== 'reload' && x.entryType !== 'trip_summary' && x.result === null;
  }) || null;
}

// Ohne eigenes Budget geht es in einem laufenden Trip nicht weiter
function needsBudget(gid) {
  var mRow = (state.groupMemberRowsMap[gid] || []).find(function (m) { return m.user_id === state.currentUser.id; });
  return Boolean(mRow) && !isTripClosed(gid) && !(Number(mRow.planned_budget) > 0);
}

function openBudgetModalIfMissing(gid) {
  if (!needsBudget(gid) || !groupModeModal.classList.contains('hidden')) return;
  var mRow = (state.groupMemberRowsMap[gid] || []).find(function (m) { return m.user_id === state.currentUser.id; });
  syncGmModeBtns(mRow.tracking_mode || 'trip_total');
  gmPlannedBudgetInput.value = '';
  groupModeModal.classList.remove('hidden');
  groupModeModal.classList.add('flex');
}

function renderGroupMyTripControls(gid) {
  var box = document.getElementById('groupMyTripControls');
  if (!box || !state.currentUser) return;
  var mRow = (state.groupMemberRowsMap[gid] || []).find(function (m) { return m.user_id === state.currentUser.id; });
  if (!mRow) { box.innerHTML = ''; return; }
  if (isTripClosed(gid)) {
    box.innerHTML = '<span class="rounded-full border border-zinc-700 bg-[#0a0a0c] px-2.5 py-0.5 text-[10px] font-medium text-zinc-400">Trip beendet · nur Ansicht</span>';
    return;
  }
  var myEntries = state.entries.filter(function (x) { return x.groupId === gid; });
  var st = calcMemberTripStats(mRow, myEntries, expensesOf(gid, state.currentUser.id));
  var label = st.mode === 'trip_total' ? 'A · Gesamt' : (st.mode === 'sub_session' ? 'B · Besuche' : 'C · Spiele');
  var budgetBadge = st.isOver
    ? '<span class="rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-rose-300">Over-Budget +' + formatEur(st.overBudget) + '</span>'
    : '<span class="rounded-full border border-zinc-800 bg-[#0a0a0c] px-2.5 py-0.5 text-[10px] text-zinc-400">Budget: ' + formatEur(st.planned) + '</span>';

  if (st.spent) {
    budgetBadge += '<span class="rounded-full border border-violet-500/40 bg-violet-500/15 px-2.5 py-0.5 text-[10px] text-violet-300">Ausgaben: ' + formatEur(st.spent) + '</span>' +
      '<span class="rounded-full border border-zinc-800 bg-[#0a0a0c] px-2.5 py-0.5 text-[10px] text-zinc-200">' + (st.mode === 'trip_total' ? 'Fürs Spielen: ' : 'Verfügbar: ') + formatEur(st.available) + '</span>';
  }

  var open = getOpenItem(gid);
  var btns;
  if (st.mode === 'trip_total') {
    btns = '<button type="button" data-ga="reload" class="group-action-btn rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/25">+ Top-up</button>' +
      '<button type="button" data-ga="final_cash_out" class="group-action-btn rounded-xl border border-emerald-500 bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400">Cashout</button>';
  } else if (open) {
    btns = '<button type="button" data-ga="reload" class="group-action-btn rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/25">+ Top-up</button>' +
      '<button type="button" data-ga="close_item" class="group-action-btn rounded-xl border border-emerald-500 bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400">' + (st.mode === 'sub_session' ? 'Besuch' : 'Spiel') + ' abschließen</button>';
  } else {
    btns = '<button type="button" data-ga="' + st.mode + '" class="group-action-btn rounded-xl border border-emerald-500 bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400">' + (st.mode === 'sub_session' ? 'Besuch' : 'Spiel') + ' starten</button>';
  }

  box.innerHTML =
    '<div class="flex flex-wrap items-center gap-2">' +
      '<span class="rounded-full border border-zinc-700 bg-[#0a0a0c] px-2.5 py-0.5 text-[10px] font-medium text-zinc-200">' + label + '</span>' +
      budgetBadge +
    '</div>' +
    '<div class="flex flex-wrap items-center gap-2">' +
      btns +
      '<button type="button" data-ga="expense" class="group-action-btn rounded-xl border border-violet-500/40 bg-violet-500/15 px-3 py-1.5 text-[11px] font-semibold text-violet-300 hover:bg-violet-500/25">+ Ausgabe</button>' +
      '<button type="button" id="openGroupModeModalBtn" title="Modus & Budget ändern" class="rounded-xl border border-zinc-800 bg-[#0a0a0c] px-2.5 py-1.5 text-[11px] text-zinc-400 hover:text-zinc-100">⚙</button>' +
    '</div>';
}

// Klicks in der A/B/C-Leiste (Reload / Restgeld / Besuch / Spiel / Einstellungen)
var groupModeModal = document.getElementById('groupModeModal');
var gmModeInput = document.getElementById('gmModeInput');
var gmPlannedBudgetInput = document.getElementById('gmPlannedBudgetInput');

function syncGmModeBtns(mode) {
  gmModeInput.value = mode;
  var locked = hasTripData(state.activeGroupId);
  // Auch das Budget ist dann fest. Ausnahme: Es wurde noch gar keines eingetragen.
  var own = (state.groupMemberRowsMap[state.activeGroupId] || []).find(function (m) { return m.user_id === state.currentUser.id; });
  var budgetLocked = locked && Number(own && own.planned_budget) > 0;
  gmPlannedBudgetInput.disabled = budgetLocked;
  gmPlannedBudgetInput.classList.toggle('opacity-40', budgetLocked);
  gmPlannedBudgetInput.title = budgetLocked ? 'Budget ist fest, weil schon Einträge vorhanden sind. Nutze Top-up.' : '';
  document.querySelectorAll('.gm-mode-btn').forEach(function (b) {
    var other = b.getAttribute('data-gm-mode') !== mode;
    b.disabled = locked && other;
    b.classList.toggle('opacity-40', locked && other);
    b.title = locked && other ? 'Wechsel nicht möglich, weil schon Einträge vorhanden sind' : '';
    b.classList.toggle('active-emerald', b.getAttribute('data-gm-mode') === mode);
  });
}

document.getElementById('groupMyTripControls').addEventListener('click', function (e) {
  if (!state.activeGroupId || !state.currentUser) return;
  if (e.target.closest('#openGroupModeModalBtn')) {
    var mRow = (state.groupMemberRowsMap[state.activeGroupId] || []).find(function (m) { return m.user_id === state.currentUser.id; });
    syncGmModeBtns((mRow && mRow.tracking_mode) || 'trip_total');
    gmPlannedBudgetInput.value = mRow ? String(mRow.planned_budget || 0) : '';
    groupModeModal.classList.remove('hidden');
    groupModeModal.classList.add('flex');
    return;
  }
  var actBtn = e.target.closest('.group-action-btn');
  if (actBtn && actBtn.getAttribute('data-ga') === 'expense') { openExpenseModal(null); return; }
  if (actBtn) {
    activeGroupEntryAction = actBtn.getAttribute('data-ga') || 'game_entry';
    var g = state.userGroups.find(function (x) { return x.id === state.activeGroupId; });
    var titles = {
      reload: 'Top-up / Over-Budget',
      final_cash_out: 'Cashout am Ende',
      sub_session: 'Besuch starten',
      game_entry: 'Neues Spiel',
      per_game: 'Spiel starten',
      close_item: 'Auszahlung eintragen'
    };
    document.getElementById('groupEntryModalTitle').textContent =
      (titles[activeGroupEntryAction] || 'Eintrag') + ' · ' + (g ? g.name : 'Trip');

    var isSingle = ['reload', 'final_cash_out', 'close_item'].indexOf(activeGroupEntryAction) !== -1;
    var stdFields = document.getElementById('geStandardFields');
    var singleWrap = document.getElementById('geSingleAmountWrap');
    var singleLabel = document.getElementById('geSingleAmountLabel');
    var singleInput = document.getElementById('geSingleAmount');

    stdFields.classList.toggle('hidden', isSingle);
    var isGame = activeGroupEntryAction === 'per_game';
    document.getElementById('geGameFields').classList.toggle('hidden', !isGame);
    document.getElementById('geResultWrap').classList.add('hidden'); // Auszahlung erst beim Abschließen
    document.getElementById('geGameType').value = '';
    document.getElementById('geGameName').value = '';
    singleWrap.classList.toggle('hidden', !isSingle);

    if (isSingle) {
    singleLabel.textContent = activeGroupEntryAction === 'reload'
        ? 'Top-up betrag eingeben:'
        : (activeGroupEntryAction === 'close_item' ? 'Auszahlung eingeben:' : 'Finaler betrag eingeben:');
           singleInput.min = activeGroupEntryAction === 'reload' ? '0.01' : '0';
           singleInput.value = '';
    if (activeGroupEntryAction === 'final_cash_out') {
     var mRowNow = (state.groupMemberRowsMap[state.activeGroupId] || []).find(function (m) {
          return m.user_id === state.currentUser.id;
    });
    if (mRowNow && mRowNow.final_cash_out !== null && mRowNow.final_cash_out !== undefined) {
    singleInput.value = String(mRowNow.final_cash_out);
    }
  }
} else {
      document.getElementById('geAmount').value = '';
      document.getElementById('geResult').value = '';
      document.getElementById('geLocation').value = state.primaryLocations[0] || state.locations[0] || '';
      document.getElementById('geNote').value = '';
    }

    groupEntryModal.classList.remove('hidden');
    groupEntryModal.classList.add('flex');
    setTimeout(function () {
      document.getElementById(isSingle ? 'geSingleAmount' : 'geAmount').focus();
    }, 50);
  }
});

document.getElementById('gmModeChoices').addEventListener('click', function (e) {
  var btn = e.target.closest('.gm-mode-btn');
  if (btn) syncGmModeBtns(btn.getAttribute('data-gm-mode'));
});
document.getElementById('cancelGroupModeBtn').addEventListener('click', function () {
  groupModeModal.classList.add('hidden');
  groupModeModal.classList.remove('flex');
  // Abbrechen ohne Budget führt zurück zur Trip-Liste
  if (state.activeGroupId && needsBudget(state.activeGroupId)) switchTab('groups');
});
document.getElementById('groupModeForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  if (!state.activeGroupId || !state.currentUser) return;
  if (!(parseFloat(gmPlannedBudgetInput.value) > 0) && !gmPlannedBudgetInput.disabled) {
    showToast('Bitte dein geplantes Budget eingeben', true);
    return;
  }
  var upd = await sb.from('group_members').update({
    tracking_mode: gmModeInput.value || 'trip_total',
    planned_budget: roundCents(parseFloat(gmPlannedBudgetInput.value) || 0)
  }).eq('group_id', state.activeGroupId).eq('user_id', state.currentUser.id);
  if (upd.error) { showToast('Fehler: ' + upd.error.message, true); return; }
  groupModeModal.classList.add('hidden');
  groupModeModal.classList.remove('flex');
  await loadGroups();
  renderGroupDetail(state.activeGroupId);
  showToast('Modus & Budget gespeichert');
});

// Roulette in Modus C: getroffene Zahlen
var RED_NUMBERS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
var rouletteEntryId = null;
var rouletteSaving = false;
var pickedNumber = null; // gewählt, aber noch nicht gespeichert

function isRoulette(x) {
  return x.entryType === 'per_game' && /roulett/i.test(x.gameType + ' ' + x.gameName);
}

function numberColor(n) {
  if (n === 0) return 'border border-emerald-500/50 bg-emerald-500/15 text-emerald-300';
  return RED_NUMBERS.indexOf(n) !== -1
    ? 'border border-rose-500/40 bg-rose-500/15 text-rose-300'
    : 'border border-zinc-700 bg-[#0a0a0c] text-zinc-200';
}

function rouletteBlock(x, canEdit) {
  var numbers = x.rouletteNumbers || [];
  if (!isRoulette(x) || (!numbers.length && !canEdit)) return '';
  // Links die Zahlen, rechts der Button
  return '<div class="mt-2 flex items-center justify-between gap-3 border-t border-zinc-800/80 pt-2">' +
    '<div class="min-w-0 break-words text-zinc-400">' + (numbers.length ? 'Getroffene Zahlen: <span class="font-semibold text-zinc-100">' + numbers.join('; ') + '</span>' : '') + '</div>' +
    (canEdit ? '<button type="button" data-roulette="' + escapeHtml(x.id) + '" class="open-roulette ml-auto shrink-0 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-[11px] font-semibold text-emerald-300 hover:bg-emerald-500/20">Getroffene Zahlen</button>' : '') +
  '</div>';
}

// Suche im Trip-Verlauf
var tripSearchBtn = document.getElementById('tripSearchBtn');
var tripSearchInput = document.getElementById('tripSearchInput');
var searchGroupId = null;

function setTripSearch(open) {
  tripSearchInput.classList.toggle('hidden', !open);
  tripSearchInput.classList.toggle('block', open);
  tripSearchBtn.classList.toggle('text-emerald-300', open);
  tripSearchBtn.setAttribute('aria-expanded', String(open));
  if (!open) tripSearchInput.value = '';
}

tripSearchBtn.addEventListener('click', function () {
  var open = tripSearchInput.classList.contains('hidden');
  setTripSearch(open);
  if (open) tripSearchInput.focus();
  renderGroupEntries(state.activeGroupId);
});
tripSearchInput.addEventListener('input', function () { renderGroupEntries(state.activeGroupId); });

function matchesTripSearch(x, query) {
  var numbers = x.rouletteNumbers || [];
  // Eine ein- oder zweistellige Zahl sucht gezielt nach Roulette-Treffern
  if (/^\d{1,2}$/.test(query)) return numbers.indexOf(Number(query)) !== -1;
  var profile = state.currentUser && x.userId === state.currentUser.id ? state.myProfile : state.friendProfilesMap[x.userId];
  var type = x.isExpense ? 'ausgabe' : (x.entryType === 'reload' ? 'top-up' : (x.entryType === 'per_game' ? 'spiel' : 'besuch'));
  var text = [type, profile && profile.display_name, x.note, x.gameType, x.gameName,
    numbers.length ? 'zahlen' : '', formatDateTime(x.timestamp), formatEur(x.amount),
    x.result === null || x.result === undefined ? '' : formatEur(x.result)].join(' ');
  return text.toLowerCase().indexOf(query) !== -1;
}

// Gruppen-Verlauf rendern
function renderGroupEntries(gid) {
  // Beim Wechsel zu einem anderen Trip beginnt die Suche leer
  if (searchGroupId !== gid) { searchGroupId = gid; setTripSearch(false); }
  var listEl = document.getElementById('groupEntriesList');
  if (!listEl) return;
  var uid = state.currentUser ? state.currentUser.id : '';
  var list = state.entries.concat(state.friendEntries)
    .filter(function (x) { return x.groupId === gid; })
    .sort(function (a, b) { return new Date(b.timestamp) - new Date(a.timestamp); });

  list = list.concat(tripExpenses.filter(function (x) { return x.group_id === gid; }).map(function (x) {
    return { isExpense: true, id: x.id, userId: x.user_id, amount: Number(x.amount), note: x.note, timestamp: x.created_at };
  })).sort(function (a, b) { return new Date(b.timestamp) - new Date(a.timestamp); });

  var query = tripSearchInput.value.trim().toLowerCase();
  if (query) {
    list = list.filter(function (x) { return matchesTripSearch(x, query); });
    if (!list.length) {
      listEl.innerHTML = '<div class="p-3 text-center text-xs text-zinc-500">Keine Treffer.</div>';
      return;
    }
  }

  if (!list.length) {
    listEl.innerHTML = '<div class="rounded-xl border border-zinc-800 bg-[#0a0a0c] p-4 text-center text-xs text-zinc-500"> Noch keine Einträge vorhanden</strong>.</div>';
    return;
  }

  listEl.innerHTML = list.map(function (x) {
    var isMe = x.userId === uid;
    var name = isMe
      ? ((state.myProfile && state.myProfile.display_name) || 'Du')
      : ((state.friendProfilesMap[x.userId] && state.friendProfilesMap[x.userId].display_name) || 'Mitglied');
    if (x.isExpense) {
      var editBtn = isMe && !isTripClosed(gid)
        ? '<button type="button" data-edit-expense="' + escapeHtml(x.id) + '" class="edit-expense mt-1 rounded-lg border border-zinc-800 px-2.5 py-1 text-[11px] text-zinc-400 hover:text-zinc-100">Bearbeiten</button>'
        : '';
      return '<div class="flex items-start justify-between gap-3 rounded-xl border border-violet-500/30 bg-violet-500/5 px-3.5 py-2.5 text-xs">' +
        '<div class="min-w-0 break-words">' +
          '<div class="font-semibold text-violet-300">Ausgabe' + (x.note ? ': ' + escapeHtml(x.note) : '') + '</div>' +
          '<div class="text-[11px] text-zinc-500">' + escapeHtml(name) + ' · ' + formatDateTime(x.timestamp) + '</div>' +
        '</div>' +
        '<div class="shrink-0 text-right"><div class="tabular-nums text-violet-300">' + formatEur(x.amount) + '</div>' + editBtn + '</div>' +
      '</div>';
    }
    var isTopUp = x.entryType === 'reload';
    var isOpen = x.result === null && (x.entryType === 'sub_session' || x.entryType === 'per_game');
    var title = isTopUp ? (x.note || 'Top-up') : (x.gameName ? x.gameType + ': ' + x.gameName : x.location);
    var details = [isTopUp ? '' : x.note, formatDateTime(x.timestamp)].filter(Boolean).join(' · ');
    var resPart = (x.result !== null && x.result !== undefined)
      ? '<div class="text-amber-400">Aus: ' + formatEur(x.result) + '</div>'
      : (isOpen ? '<div class="text-amber-300">offen</div>' : '');
    // Zwei Zeilen, damit auf dem Handy nichts abgeschnitten wird
    return '<div class="rounded-xl border border-zinc-800 bg-[#0a0a0c] px-3.5 py-2.5 text-xs">' +
      '<div class="flex items-start justify-between gap-3">' +
      '<div class="min-w-0 break-words">' +
        '<div class="font-semibold text-zinc-100">' + escapeHtml(title) + '</div>' +
        '<div class="text-[11px] text-zinc-500">' + escapeHtml(name) + ' · ' + escapeHtml(details) + '</div>' +
      '</div>' +
      '<div class="shrink-0 text-right tabular-nums"><div class="text-sky-400">-' + formatEur(x.amount) + '</div>' + resPart + '</div>' +
      '</div>' +
      rouletteBlock(x, isMe && !isTripClosed(gid)) +
    '</div>';
  }).join('');
}

// Roulette-Zahlen: jede Änderung wird sofort gespeichert
var rouletteModal = document.getElementById('rouletteModal');
var roulettePad = document.getElementById('roulettePad');
roulettePad.innerHTML = Array.from({ length: 37 }, function (_, n) {
  // Platz wie auf dem Tisch: oben 3, 6, 9 …, Mitte 2, 5, 8 …, unten 1, 4, 7 …
  var place = n ? ' style="--col:' + (Math.ceil(n / 3) + 1) + ';--row:' + (3 - (n - 1) % 3) + '"' : '';
  return '<button type="button" data-number="' + n + '"' + place + ' class="rounded-md text-xs font-semibold ' + numberColor(n) + '">' + n + '</button>';
}).join('');

function rouletteEntry() {
  return state.entries.find(function (x) { return x.id === rouletteEntryId; });
}

function renderRouletteModal() {
  var entry = rouletteEntry();
  var numbers = (entry && entry.rouletteNumbers) || [];
  document.getElementById('rouletteList').textContent = numbers.length
    ? 'Bisher: ' + numbers.join('; ')
    : 'Noch keine Zahl eingetragen.';
  document.getElementById('rouletteUndoBtn').disabled = !numbers.length;
  roulettePad.querySelectorAll('[data-number]').forEach(function (b) {
    var picked = Number(b.getAttribute('data-number')) === pickedNumber;
    b.classList.toggle('number-picked', picked);
    b.setAttribute('aria-pressed', String(picked));
  });
}

async function saveRouletteNumbers(numbers) {
  var entry = rouletteEntry();
  if (!entry || rouletteSaving) return false;
  rouletteSaving = true;
  try {
    var res = await sb.from('entries').update({ roulette_numbers: numbers }).eq('id', entry.id).select('id');
    if (res.error || !res.data.length) {
      console.error(res.error);
      showToast('Zahl nicht gespeichert' + (res.error ? ': ' + res.error.message : ''), true);
      return false;
    }
    entry.rouletteNumbers = numbers;
    return true;
  } finally {
    rouletteSaving = false;
  }
}

function closeRouletteModal() {
  pickedNumber = null;
  rouletteModal.classList.add('hidden');
  rouletteModal.classList.remove('flex');
  if (state.activeTab === 'group-detail') renderGroupDetail(state.activeGroupId);
  else renderQuickTrip();
}

function openRouletteModal(entryId) {
  rouletteEntryId = entryId;
  pickedNumber = null;
  renderRouletteModal();
  rouletteModal.classList.remove('hidden');
  rouletteModal.classList.add('flex');
}

document.getElementById('groupEntriesList').addEventListener('click', function (e) {
  var btn = e.target.closest('.open-roulette');
  if (btn) openRouletteModal(btn.getAttribute('data-roulette'));
});
// Pro Öffnen genau eine Zahl: nochmal antippen wählt sie ab
roulettePad.addEventListener('click', function (e) {
  var btn = e.target.closest('[data-number]');
  if (!btn) return;
  var n = Number(btn.getAttribute('data-number'));
  pickedNumber = pickedNumber === n ? null : n;
  renderRouletteModal();
});
document.getElementById('rouletteUndoBtn').addEventListener('click', async function () {
  var entry = rouletteEntry();
  if (entry && await saveRouletteNumbers((entry.rouletteNumbers || []).slice(0, -1))) renderRouletteModal();
});
document.getElementById('closeRouletteBtn').addEventListener('click', async function () {
  var entry = rouletteEntry();
  if (pickedNumber !== null && entry) {
    var saved = await saveRouletteNumbers((entry.rouletteNumbers || []).concat(pickedNumber));
    if (!saved) return;
  }
  closeRouletteModal();
});
// Daneben tippen bricht ab, ohne zu speichern
rouletteModal.addEventListener('click', function (e) { if (e.target === rouletteModal) closeRouletteModal(); });

// Ausgaben anlegen, bearbeiten, löschen
var expenseModal = document.getElementById('tripExpenseModal');
var expenseAmount = document.getElementById('tripExpenseAmount');
var expenseNote = document.getElementById('tripExpenseNote');

function openExpenseModal(expense) {
  editExpenseId = expense ? expense.id : null;
  document.getElementById('tripExpenseTitle').textContent = expense ? 'Ausgabe bearbeiten' : 'Neue Ausgabe';
  expenseAmount.value = expense ? String(expense.amount) : '';
  expenseNote.value = expense ? expense.note : '';
  document.getElementById('deleteTripExpenseBtn').classList.toggle('hidden', !expense);
  expenseModal.classList.remove('hidden');
  expenseModal.classList.add('flex');
  setTimeout(function () { expenseAmount.focus(); }, 50);
}

function closeExpenseModal() {
  expenseModal.classList.add('hidden');
  expenseModal.classList.remove('flex');
}

async function afterExpenseChange(res, message) {
  // Ohne betroffene Zeile wurde nichts gespeichert
  if (res.error || !res.data.length) {
    console.error(res.error);
    showToast('Nicht gespeichert: ' + (res.error ? res.error.message : 'Läuft der Trip noch?'), true);
    return;
  }
  closeExpenseModal();
  await loadGroups();
  renderGroupDetail(state.activeGroupId);
  showToast(message, message === 'Ausgabe gelöscht');
}

document.getElementById('cancelTripExpenseBtn').addEventListener('click', closeExpenseModal);
expenseModal.addEventListener('click', function (e) { if (e.target === expenseModal) closeExpenseModal(); });

document.getElementById('groupEntriesList').addEventListener('click', function (e) {
  var btn = e.target.closest('.edit-expense');
  if (!btn) return;
  var expense = tripExpenses.find(function (x) { return x.id === btn.getAttribute('data-edit-expense'); });
  if (expense) openExpenseModal(expense);
});

document.getElementById('tripExpenseForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  if (!state.currentUser || !state.activeGroupId) return;
  var amount = roundCents(parseFloat(expenseAmount.value));
  if (!(amount > 0)) { showToast('Bitte Betrag eingeben', true); return; }
  var row = { amount: amount, note: expenseNote.value.trim() };
  var saveBtn = document.getElementById('saveTripExpenseBtn');
  saveBtn.disabled = true;
  try {
    var res = editExpenseId
      ? await sb.from('trip_expenses').update(row).eq('id', editExpenseId).select('id')
      : await sb.from('trip_expenses').insert(Object.assign({ group_id: state.activeGroupId, user_id: state.currentUser.id }, row)).select('id');
    await afterExpenseChange(res, 'Ausgabe gespeichert');
  } finally {
    saveBtn.disabled = false;
  }
});

document.getElementById('deleteTripExpenseBtn').addEventListener('click', function () {
  var id = editExpenseId;
  closeExpenseModal();
  openConfirm('Ausgabe löschen?', 'Diese Ausgabe wird dauerhaft entfernt.', async function () {
    await afterExpenseChange(await sb.from('trip_expenses').delete().eq('id', id).select('id'), 'Ausgabe gelöscht');
  });
});

// Quick Entry Modal in Gruppe
var groupEntryModal = document.getElementById('groupEntryModal');
var groupEntryForm = document.getElementById('groupEntryForm');
var openGroupEntryBtn = document.getElementById('openGroupEntryBtn');
if (openGroupEntryBtn) {
  openGroupEntryBtn.addEventListener('click', function () {
    if (!state.activeGroupId) return;
    var g = state.userGroups.find(function (x) { return x.id === state.activeGroupId; });
    document.getElementById('groupEntryModalTitle').textContent = 'Eintrag · ' + (g ? g.name : 'Gruppe');
    document.getElementById('geAmount').value = '';
    document.getElementById('geResult').value = '';
    document.getElementById('geLocation').value = state.primaryLocations[0] || state.locations[0] || '';
    document.getElementById('geNote').value = '';
    groupEntryModal.classList.remove('hidden');
    groupEntryModal.classList.add('flex');
    setTimeout(function () { document.getElementById('geAmount').focus(); }, 50);
  });
}
document.getElementById('cancelGroupEntryBtn').addEventListener('click', function () {
  groupEntryModal.classList.add('hidden');
  groupEntryModal.classList.remove('flex');
});
groupEntryModal.addEventListener('click', function (e) {
  if (e.target === groupEntryModal) {
    groupEntryModal.classList.add('hidden');
    groupEntryModal.classList.remove('flex');
  }
});
// Eine Logik für die Trip-Ansicht und die Eintragen-Seite
async function saveTripAction(gid, action, v) {
  // Modus A: Restgeld speichern (überschreibbar)
  if (action === 'final_cash_out') {
    var finalVal = parseFloat(v.single);
    if (isNaN(finalVal) || finalVal < 0) { showToast('Bitte gültige Bilanz eingeben', true); return; }
    var upd = await sb.from('group_members').update({
      final_cash_out: roundCents(finalVal)
    }).eq('group_id', gid).eq('user_id', state.currentUser.id);
    if (upd.error) { showToast('Fehler: ' + upd.error.message, true); return; }
    return { message: 'Cashout gespeichert', full: false };
  }

  // B/C: laufenden Besuch bzw. laufendes Spiel mit der Auszahlung abschließen
  if (action === 'close_item') {
    var item = getOpenItem(gid);
    var out = parseFloat(v.single);
    if (!item || isNaN(out) || out < 0) { showToast('Bitte Auszahlung eingeben', true); return; }
    var cRes = await sb.from('entries').update({ result: roundCents(out) }).eq('id', item.id);
    if (cRes.error) { showToast('Fehler: ' + cRes.error.message, true); return; }
    return { message: 'Abgeschlossen', full: true };
  }

  // Top-up (in B/C gehört er zum laufenden Besuch bzw. Spiel)
  if (action === 'reload') {
    var reloadAmt = parseFloat(v.single);
    if (isNaN(reloadAmt) || reloadAmt <= 0) { showToast('Bitte Betrag eingeben', true); return; }
    var mRowTop = (state.groupMemberRowsMap[gid] || []).find(function (m) { return m.user_id === state.currentUser.id; });
    var parent = mRowTop && mRowTop.tracking_mode !== 'trip_total' ? getOpenItem(gid) : null;
    // In B/C zählt ein Top-up erst als "over", wenn das Gesamtbudget überschritten ist
    var over = !parent || calcPocketMoney(state.entries
      .filter(function (x) { return x.groupId === gid; })
      .concat({ entryType: 'reload', parentId: parent.id, amount: reloadAmt })
      .concat(expensesAsRounds(expensesOf(gid, state.currentUser.id)))) > Number(mRowTop.planned_budget || 0);
    var pNameReload = (state.myProfile && state.myProfile.display_name) || state.players[0] || 'Ich';
    var rRes = await sb.from('entries').insert({
      user_id: state.currentUser.id,
      player_name: pNameReload,
      type: 'deposit',
      amount: roundCents(reloadAmt),
      location_name: 'Reload',
      note: over ? 'Top-up (Over-Budget)' : 'Top-up',
      parent_entry_id: parent ? parent.id : null,
      result: null,
      group_id: gid,
      entry_type: 'reload',
      is_over_budget: over,
      timestamp: new Date().toISOString()
    }).select().single();
    if (rRes.error) { showToast('Fehler: ' + rRes.error.message, true); return; }

    return { message: 'Top-up gespeichert', full: true };
  }

  // Standard-Eintrag (Modus B/C: Besuch oder Spiel)
  var amount = parseFloat(v.amount);
  if (isNaN(amount) || amount <= 0) { showToast('Bitte Betrag eingeben', true); return; }
  // Ohne Auszahlung bleibt der Besuch bzw. das Spiel offen
  var result = v.result === undefined || v.result === '' ? null : parseFloat(v.result);
  if (result !== null && !(result >= 0)) { showToast('Bitte gültige Auszahlung eingeben', true); return; }
  var isGameStart = action === 'per_game';
  var gameType = v.gameType;
  var gameName = (v.gameName || '').trim();
  if (isGameStart && (!gameType || !gameName)) { showToast('Bitte Spielart und Spiel angeben', true); return; }
  var loc = action === 'per_game' ? 'Spiel' : 'Besuch'; // Ort wird nicht abgefragt
  var note = (v.note || '').trim();
  var pName = (state.myProfile && state.myProfile.display_name) || state.players[0] || 'Ich';
  var isOver = false;

  var mRow = (state.groupMemberRowsMap[gid] || []).find(function (m) { return m.user_id === state.currentUser.id; });
  if (mRow && Number(mRow.planned_budget) > 0) {
    var items = state.entries
      .filter(function (x) { return x.groupId === gid; })
      .concat({ amount: amount, result: null, timestamp: new Date().toISOString() })
      .concat(expensesAsRounds(expensesOf(gid, state.currentUser.id)));
    if (calcPocketMoney(items) > Number(mRow.planned_budget)) isOver = true;
  }

  var res = await sb.from('entries').insert({
    user_id: state.currentUser.id,
    player_name: pName,
    type: 'deposit',
    amount: roundCents(amount),
    location_name: loc,
    note: note,
    result: result === null ? null : roundCents(result),
    game_type: isGameStart ? gameType : null,
    game_name: isGameStart ? gameName : null,
    group_id: gid,
    entry_type: action || 'game_entry',
    is_over_budget: isOver,
    timestamp: new Date().toISOString()
  }).select().single();
  if (res.error) { showToast('Fehler: ' + res.error.message, true); return; }

  return { message: isOver ? 'Gespeichert (Over-Budget)' : 'Gespeichert (Gruppe & privat)', full: true };
}

async function reloadAfterTripSave(saved) {
  if (saved.full) await loadAllData(); else await loadGroups();
  if (state.activeTab === 'group-detail' && state.activeGroupId) renderGroupDetail(state.activeGroupId);
  showToast(saved.message);
}

groupEntryForm.addEventListener('submit', async function (e) {
  e.preventDefault();
  if (!state.currentUser || !state.activeGroupId) return;
  var val = function (id) { return document.getElementById(id).value; };
  var saved = await saveTripAction(state.activeGroupId, activeGroupEntryAction, {
    single: val('geSingleAmount'), amount: val('geAmount'), gameType: val('geGameType'),
    gameName: val('geGameName'), note: val('geNote')
  });
  if (!saved) return;
  groupEntryModal.classList.add('hidden');
  groupEntryModal.classList.remove('flex');
  await reloadAfterTripSave(saved);
});

// ---- Trip-Modus auf der Eintragen-Seite ----
var quickTripId = null;
var quickAction = 'reload';
var quickKey = null; // Felder werden nur geleert, wenn sich die Lage ändert

function myTripRow(gid) {
  return (state.groupMemberRowsMap[gid] || []).find(function (m) { return state.currentUser && m.user_id === state.currentUser.id; });
}
// Älteste zuerst, so stehen die Knöpfe von links nach rechts
export function openTrips() {
  var when = function (g) { return new Date(g.start_date || g.created_at || 0).getTime(); };
  return state.userGroups.filter(function (g) { return g.status !== 'closed' && myTripRow(g.id); })
    .sort(function (a, b) { return when(a) - when(b); });
}
function el(id) { return document.getElementById(id); }
function show(id, visible) { el(id).classList.toggle('hidden', !visible); }

var ACTION_STYLE = {
  reload: ['+ Top-up', 'border-amber-500/40 bg-amber-500/15 text-amber-300'],
  final_cash_out: ['Cashout', 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'],
  close_item: ['Abschließen', 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'],
  sub_session: ['Besuch starten', 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'],
  per_game: ['Spiel starten', 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'],
  expense: ['+ Ausgabe', 'border-violet-500/40 bg-violet-500/15 text-violet-300']
};
var AMOUNT_LABEL = {
  reload: 'Top-up Betrag', final_cash_out: 'Restgeld am Ende', close_item: 'Auszahlung',
  sub_session: 'Betrag eingeben', per_game: 'Betrag eingeben', expense: 'Ausgabe'
};

// Zeigt die Maske für den gewünschten Trip und gibt zurück, welcher es geworden ist
export function renderQuickTrip(wantedId) {
  var trips = openTrips();
  if (!trips.length) { quickKey = null; return null; }
  if (wantedId) quickTripId = wantedId;
  if (!trips.some(function (g) { return g.id === quickTripId; })) quickTripId = trips[0].id;

  var row = myTripRow(quickTripId);
  var mode = row.tracking_mode || 'trip_total';
  var missing = needsBudget(quickTripId);
  show('tqBudgetHint', missing);
  show('tqBody', !missing);

  var mine = state.entries.filter(function (x) { return x.groupId === quickTripId; });
  var st = calcMemberTripStats(row, mine, expensesOf(quickTripId, state.currentUser.id));
  // Bei "Gesamt" erhöhen Top-ups das Budget, sonst zählt das geplante Budget
  var reloads = mode === 'trip_total' ? mine.reduce(function (a, x) { return a + (x.entryType === 'reload' ? Number(x.amount) : 0); }, 0) : 0;
  var full = st.planned + reloads;
  el('tqBudget').textContent = formatEur(st.planned);
  el('tqInfo').textContent = mode === 'trip_total' ? 'A · Gesamt' : (mode === 'sub_session' ? 'B · Besuche' : 'C · Spiele');
  el('tqRest').textContent = (mode === 'trip_total' ? 'Fürs Spielen: ' : 'Verbleibend: ') + formatEur(st.available);
  el('tqBar').style.width = (full > 0 ? Math.max(0, Math.min(100, st.available / full * 100)) : 0) + '%';
  show('tqOver', st.isOver);
  el('tqOver').textContent = 'Over-Budget +' + formatEur(st.overBudget);
  if (missing) return quickTripId;

  var open = mode === 'trip_total' ? null : getOpenItem(quickTripId);
  var actions = mode === 'trip_total' ? ['reload', 'final_cash_out', 'expense']
    : (open ? ['reload', 'close_item', 'expense'] : [mode, 'expense']);
  var key = [quickTripId, mode, open ? open.id : '', row.final_cash_out].join('|');
  if (key !== quickKey) {
    quickKey = key;
    quickAction = mode === 'trip_total' ? 'final_cash_out' : (open ? 'close_item' : mode);
    clearQuickFields();
  }

  el('tqActions').innerHTML = actions.map(function (a) {
    var active = a === quickAction;
    return '<button type="button" data-tq-action="' + a + '" aria-pressed="' + active + '" class="rounded-xl border px-4 py-2.5 text-xs font-semibold ' + ACTION_STYLE[a][1] + (active ? ' ring-2 ring-current' : ' opacity-60') + '">' + ACTION_STYLE[a][0] + '</button>';
  }).join('');

  var starts = quickAction === 'sub_session' || quickAction === 'per_game';
  var isGame = quickAction === 'per_game';
  var roulette = Boolean(open && isRoulette(open));
  el('tqAmountLabel').textContent = AMOUNT_LABEL[quickAction];
  show('tqGameWrap', isGame);
  show('tqNoteWrap', starts || quickAction === 'expense');
  el('tqNoteLabel').textContent = quickAction === 'expense' ? 'Wofür?' : 'Notiz';
  el('tqNote').placeholder = quickAction === 'expense' ? 'z.B. Getränke, Essen…' : 'z.B. Abend 1';
  show('tqNumbersBtn', roulette);
  if (roulette) el('tqNumbersBtn').textContent = 'Zahlen erfassen · ' + (open.rouletteNumbers || []).length + ' Treffer';

  var title = isGame ? 'Spieldetails' : (quickAction === 'sub_session' ? 'Besuch' : (quickAction === 'expense' ? 'Ausgabe' : ''));
  if (open && quickAction !== 'expense') title = 'Läuft: ' + (open.gameName || open.location) + ' · ' + formatEur(open.amount);
  el('tqSideTitle').textContent = title;
  show('tqSideTitle', Boolean(title));

  // Zwei Spalten nur, wenn rechts auch etwas steht
  var two = Boolean(title);
  el('tqGrid').className = 'grid grid-cols-1 gap-4 ' + (two ? 'md:grid-cols-2' : 'mx-auto w-full md:max-w-md');
  el('tqSide').className = 'flex flex-col gap-3 ' + (two ? 'rounded-2xl border border-zinc-800 bg-[#111115]/95 p-4 backdrop-blur-sm md:p-6' : '');

  var sym = getCurrencySymbol();
  el('tqPresets').querySelectorAll('[data-tq-preset]').forEach(function (b) { b.textContent = b.getAttribute('data-tq-preset') + ' ' + sym; });
  markQuickPreset();
  return quickTripId;
}

function clearQuickFields() {
  ['tqAmount', 'tqGameType', 'tqGameName', 'tqNote'].forEach(function (id) { el(id).value = ''; });
  if (quickAction !== 'final_cash_out') return;
  var row = myTripRow(quickTripId);
  if (row && row.final_cash_out !== null && row.final_cash_out !== undefined) el('tqAmount').value = String(row.final_cash_out).replace('.', ',');
}

// "1.234,50" wird zu "1234.50"
function quickAmount() {
  var v = el('tqAmount').value.replace(/[^0-9.,]/g, '');
  return v.indexOf(',') === -1 ? v : v.replace(/\./g, '').replace(',', '.');
}

function markQuickPreset() {
  el('tqPresets').querySelectorAll('[data-tq-preset]').forEach(function (b) {
    b.classList.toggle('active-emerald', Number(b.getAttribute('data-tq-preset')) === Number(quickAmount()));
  });
}

el('tqAmount').addEventListener('input', markQuickPreset);
el('tqPresets').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-tq-preset]');
  if (!btn) return;
  el('tqAmount').value = btn.getAttribute('data-tq-preset');
  markQuickPreset();
});
el('tqKeys').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-tq-key]');
  if (!btn) return;
  var key = btn.getAttribute('data-tq-key'), value = el('tqAmount').value.replace('.', ',');
  if (key === 'del') value = value.slice(0, -1);
  else if (key === ',') { if (value.indexOf(',') === -1) value = (value || '0') + ','; }
  else if (/^\d{0,7}(,\d{0,2})?$/.test(value + key)) value = value === '0' ? key : value + key;
  el('tqAmount').value = value;
  markQuickPreset();
});
el('tqActions').addEventListener('click', function (e) {
  var btn = e.target.closest('[data-tq-action]');
  if (!btn || btn.getAttribute('data-tq-action') === quickAction) return;
  quickAction = btn.getAttribute('data-tq-action');
  clearQuickFields();
  renderQuickTrip();
});
el('tqNumbersBtn').addEventListener('click', function () {
  var open = getOpenItem(quickTripId);
  if (open) openRouletteModal(open.id);
});
el('tqBudgetBtn').addEventListener('click', function () {
  state.activeGroupId = quickTripId;
  switchTab('group-detail');
});

async function saveQuickExpense() {
  var amount = roundCents(parseFloat(quickAmount()));
  if (!(amount > 0)) { showToast('Bitte Betrag eingeben', true); return null; }
  var res = await sb.from('trip_expenses')
    .insert({ group_id: quickTripId, user_id: state.currentUser.id, amount: amount, note: el('tqNote').value.trim() }).select('id');
  if (res.error || !res.data.length) {
    showToast('Nicht gespeichert: ' + (res.error ? res.error.message : 'Läuft der Trip noch?'), true);
    return null;
  }
  return { message: 'Ausgabe gespeichert', full: false };
}

el('tripQuickForm').addEventListener('submit', async function (e) {
  e.preventDefault();
  if (!state.currentUser || !quickTripId || needsBudget(quickTripId)) return;
  var btn = el('tqSubmit');
  btn.disabled = true;
  try {
    var saved = quickAction === 'expense' ? await saveQuickExpense()
      : await saveTripAction(quickTripId, quickAction, {
        single: quickAmount(), amount: quickAmount(),
        gameType: el('tqGameType').value, gameName: el('tqGameName').value, note: el('tqNote').value
      });
    if (!saved) return;
    quickKey = null;
    await reloadAfterTripSave(saved);
  } finally {
    btn.disabled = false;
  }
});

var endTripModal = document.getElementById('endTripModal');
var endTripMembersList = document.getElementById('endTripMembersList');
var endTripStatusHint = document.getElementById('endTripStatusHint');
var confirmEndTripBtn = document.getElementById('confirmEndTripBtn');

function getMemberTripCompletion(m, mEntries) {
  var mode = m.tracking_mode || 'trip_total';
  if (mode === 'trip_total') {
    var hasFinal = m.final_cash_out !== null && m.final_cash_out !== undefined;
    var outVal = hasFinal ? Number(m.final_cash_out) : 0;
    return { ready: hasFinal, cashOut: outVal, mode: mode };
  }
  var sumRes = mEntries.reduce(function (a, x) { return a + (Number(x.result) || 0); }, 0);
  var hasOpen = mEntries.some(function (x) { return x.entryType !== 'reload' && x.result === null; });
  return { ready: !hasOpen, cashOut: sumRes, mode: mode };
}

function openEndTripModal(gid) {
  if (!endTripModal || !state.currentUser) return;
  var g = state.userGroups.find(function (x) { return x.id === gid; });
  if (!g) return;

  var memberRows = state.groupMemberRowsMap[gid] || [];
  var allGroupEntries = state.entries.concat(state.friendEntries).filter(function (x) {
    return x.groupId === gid && x.entryType !== 'trip_summary';
  });

  document.getElementById('endTripTitle').textContent = 'Trip beenden · ' + g.name;

  var missingCount = 0;
  endTripMembersList.innerHTML = memberRows.map(function (m) {
    var isMe = m.user_id === state.currentUser.id;
    var prof = isMe ? (state.myProfile || { display_name: 'Du' }) : (state.friendProfilesMap[m.user_id] || { display_name: 'Mitglied' });
    var mEntries = allGroupEntries.filter(function (x) { return x.userId === m.user_id; });
    var comp = getMemberTripCompletion(m, mEntries);
    if (!comp.ready) missingCount++;

    var inputVal = comp.mode === 'trip_total'
      ? (m.final_cash_out !== null && m.final_cash_out !== undefined ? String(m.final_cash_out) : '')
      : String(comp.cashOut);

    return '<div class="rounded-xl border border-zinc-800 bg-[#0a0a0c] p-3 space-y-1.5">' +
      '<div class="flex items-center justify-between text-xs">' +
        '<span class="font-semibold text-zinc-100">' + escapeHtml(prof.display_name) + '</span>' +
        '<span class="text-[10px] ' + (comp.ready ? 'text-emerald-400' : 'text-amber-400') + '">' + (comp.ready ? 'Bereit' : 'Offen') + '</span>' +
      '</div>' +
      '<input type="number" step="0.01" min="0" data-end-user="' + escapeHtml(m.user_id) + '" data-end-mode="' + escapeHtml(comp.mode) + '" ' +
        'value="' + escapeHtml(inputVal) + '" ' + (!isMe ? 'disabled ' : '') +
        'placeholder="Finaler Cashout (€)" ' +
        'class="end-trip-cashout w-full rounded-lg border border-zinc-800 bg-[#111115] px-3 py-1.5 text-xs text-zinc-100 outline-none focus:border-emerald-500 disabled:opacity-60" />' +
    '</div>';
  }).join('');

  endTripStatusHint.textContent = missingCount > 0
    ? (missingCount + ' Teilnehmer hat/haben noch kein finales Ergebnis eingetragen.')
    : 'Alle Teilnehmer sind bereit – beim Abschließen wird die Bilanz in den Verlauf übernommen.';
  confirmEndTripBtn.disabled = missingCount > 0;

  endTripModal.classList.remove('hidden');
  endTripModal.classList.add('flex');
}

var openEndTripBtn = document.getElementById('openEndTripModalBtn');
if (openEndTripBtn) {
  openEndTripBtn.addEventListener('click', function () {
    if (state.activeGroupId) openEndTripModal(state.activeGroupId);
  });
}
var cancelEndTripBtn = document.getElementById('cancelEndTripBtn');
if (cancelEndTripBtn) {
  cancelEndTripBtn.addEventListener('click', function () {
    endTripModal.classList.add('hidden');
    endTripModal.classList.remove('flex');
  });
}

var endTripForm = document.getElementById('endTripForm');
if (endTripForm) {
  endTripForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    if (!state.currentUser || !state.activeGroupId) return;
    var g = state.userGroups.find(function (x) { return x.id === state.activeGroupId; });
    if (!g) return;

    var myInput = endTripMembersList.querySelector('.end-trip-cashout[data-end-user="' + state.currentUser.id + '"]');
    if (myInput && myInput.getAttribute('data-end-mode') === 'trip_total') {
      var val = parseFloat(myInput.value);
      if (isNaN(val) || val < 0) { showToast('Bitte den finalen Cashout eintragen', true); return; }
      var updRes = await sb.from('group_members')
        .update({ final_cash_out: roundCents(val) })
        .eq('group_id', state.activeGroupId)
        .eq('user_id', state.currentUser.id);
      if (updRes.error) { showToast('Fehler: ' + updRes.error.message, true); return; }
    }

    await loadGroups();
    var memberRows = state.groupMemberRowsMap[state.activeGroupId] || [];
    var allGroupEntries = state.entries.concat(state.friendEntries).filter(function (x) {
      return x.groupId === state.activeGroupId && x.entryType !== 'trip_summary';
    });

    var allReady = memberRows.every(function (m) {
      var mEntries = allGroupEntries.filter(function (x) { return x.userId === m.user_id; });
      return getMemberTripCompletion(m, mEntries).ready;
    });
    if (!allReady) {
      openEndTripModal(state.activeGroupId);
      showToast('Noch nicht alle Bilanzen vollständig', true);
      return;
    }

    // Bilanzen für alle Mitglieder und das Schließen übernimmt die Datenbank (supabase/close_trip.sql)
    var closeRes = await sb.rpc('close_trip', { p_group_id: state.activeGroupId });
    if (closeRes.error) {
      console.error(closeRes.error);
      showToast('Trip nicht beendet: ' + closeRes.error.message, true);
      return;
    }

    endTripModal.classList.add('hidden');
    endTripModal.classList.remove('flex');
    await loadAllData();
    switchTab('group-detail');
    showToast('Trip beendet, alle Bilanzen im Verlauf');
  });
}

// Nach dem Beitritt über einen Einladungslink
export function askGroupModeIfMissing() {
  var myMemberRow = (state.groupMemberRowsMap[state.activeGroupId] || []).find(function (m) { return m.user_id === state.currentUser.id; });
  if (!myMemberRow || !(Number(myMemberRow.planned_budget) > 0)) {
    syncGmModeBtns((myMemberRow && myMemberRow.tracking_mode) || 'trip_total');
    gmPlannedBudgetInput.value = '';
    groupModeModal.classList.remove('hidden');
    groupModeModal.classList.add('flex');
  }
}
