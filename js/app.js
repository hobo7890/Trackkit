import { ensureProfile, initAuth } from './auth.js';
import { renderPlayerChips, renderLocationButtons } from './entry.js';
import { renderFeed } from './feed.js';
import { syncLocationFilters, syncPlayerFilter } from './filters.js';
import { initFriends, renderFriendsTab } from './friends.js';
import { currentLang, currentCurrency, saveLanguage, saveCurrency, t, translateStaticTexts, getCurrencySymbol } from './i18n.js';
import { renderSplitSliders } from './split.js';
import { DEFAULT_GAMES, MAX_PRIMARY_LOCATIONS, state } from './state.js';
import { renderOverview } from './stats.js';
import { sb } from './supabase.js';
import { initGroups, loadGroups, renderGroupsList, renderGroupDetail, askGroupModeIfMissing } from './trips.js';
import { openConfirm } from './ui.js';
import { safeReadLS, roundCents, escapeHtml, showToast } from './utils.js';

    document.addEventListener('DOMContentLoaded', function () {
      'use strict';


      var LS_PLAYERS = 'sessionlog_players_v1';
      var LS_LOCATIONS = 'sessionlog_locations_v2';
      var LS_PRIMARY = 'sessionlog_primary_locations_v1';
      var LS_GAMES = 'sessionlog_games_v1';
      var LS_ENTRIES = 'sessionlog_entries_v1';

      var TAB_ORDER = ['add', 'feed', 'overview', 'friends', 'friends-manage', 'groups', 'groups-manage', 'group-detail', 'settings', 'preferences'];






      var authScreen = document.getElementById('authScreen');
      var appShell = document.getElementById('appShell');




      // --- LOAD DATA ---
      async function loadAllData() {
        if (!state.currentUser) return;
        var uid = state.currentUser.id;

        var [pRes, lRes, gRes, eRes, fRes] = await Promise.all([
          sb.from('players').select('name').eq('user_id', uid).order('created_at', { ascending: true }),
          sb.from('locations').select('name, is_primary').eq('user_id', uid).order('created_at', { ascending: true }),
          sb.from('games').select('name').eq('user_id', uid).order('created_at', { ascending: false }),
          sb.from('entries').select('*').order('timestamp', { ascending: false }),
          sb.from('friendships').select('*').or('requester_id.eq.' + uid + ',addressee_id.eq.' + uid)
        ]);

        state.players = (pRes.data || []).map(function (x) { return x.name; });
        state.locations = (lRes.data || []).map(function (x) { return x.name; });
        state.primaryLocations = (lRes.data || []).filter(function (x) { return x.is_primary; }).map(function (x) { return x.name; }).slice(0, MAX_PRIMARY_LOCATIONS);
        state.games = (gRes.data && gRes.data.length) ? gRes.data.map(function (x) { return x.name; }) : DEFAULT_GAMES.slice();
        state.friendships = fRes.data || [];

        var peerIds = [];
        state.friendships.forEach(function (f) {
          var other = f.requester_id === uid ? f.addressee_id : f.requester_id;
          if (other && peerIds.indexOf(other) === -1) peerIds.push(other);
        });
        state.friendProfilesMap = {};
        if (peerIds.length) {
          var profRes = await sb.from('profiles').select('id, display_name, friend_code').in('id', peerIds);
          (profRes.data || []).forEach(function (p) { state.friendProfilesMap[p.id] = p; });
        }

        var allEntries = (eRes.data || []).map(function (row) {
          return {
            id: row.id,
            userId: row.user_id,
            player: row.player_name,
            type: row.type || 'deposit',
            amount: Number(row.amount),
            location: row.location_name,
            note: row.note || '',
            result: row.result !== null && row.result !== undefined ? Number(row.result) : null,
            splitGroupId: row.split_group_id || null,
            groupId: row.group_id || null,
            entryType: row.entry_type || 'game_entry',
            tripSummaryGroupId: row.trip_summary_group_id || null,
            isOverBudget: Boolean(row.is_over_budget),
            timestamp: row.timestamp
          };
        });

        state.entries = allEntries.filter(function (x) { return x.userId === uid; });
        state.friendEntries = allEntries.filter(function (x) { return x.userId !== uid; });

        state.selectedPlayer = state.players[0] || '';
        state.selectedLocation = state.primaryLocations[0] || state.locations[0] || '';

        renderPlayerChips();
        renderLocationButtons();
        syncPlayerFilter();
        syncLocationFilters();
        renderFriendsTab();
        renderSettings();
        if (state.activeTab === 'feed') renderFeed();
        if (state.activeTab === 'overview') renderOverview();
        checkLocalImportBanner();
        await loadGroups();
      }

      function checkLocalImportBanner() {
        var banner = document.getElementById('localImportBanner');
        var hasLocal = safeReadLS(LS_ENTRIES, []).length > 0 || safeReadLS(LS_PLAYERS, []).length > 0 || safeReadLS(LS_LOCATIONS, []).length > 0;
        var cloudEmpty = state.entries.length === 0 && state.players.length === 0 && state.locations.length === 0;
        banner.classList.toggle('hidden', !(hasLocal && cloudEmpty));
      }

      async function onSignedIn(user) {
        state.currentUser = user;
        state.myProfile = await ensureProfile(user);
        var displayName = state.myProfile.display_name || user.email.split('@')[0];
        document.getElementById('sidebarUserName').textContent = displayName;
        document.getElementById('mobileUserName').textContent = displayName;
        document.getElementById('myFriendCodeDisplay').textContent = state.myProfile.friend_code || 'TRK-------';
        authScreen.classList.add('hidden');
        appShell.classList.remove('hidden');
        await loadAllData();
        // Prüfen, ob ein Gruppen-Einladungslink (?join=CODE) geöffnet wurde
        var urlParams = new URLSearchParams(window.location.search);
        var joinCode = urlParams.get('join');
        if (joinCode) {
          try {
            var joinRes = await sb.rpc('join_group_by_invite_code', { target_code: joinCode });
            if (joinRes.error) throw joinRes.error;
            window.history.replaceState({}, document.title, window.location.pathname);
            await loadGroups();
            if (joinRes.data) {
              state.activeGroupId = joinRes.data;
              switchTab('group-detail');
              askGroupModeIfMissing();
            }
            showToast('Gruppe beigetreten!');
          } catch (joinErr) {
            showToast('Link ungültig oder abgelaufen');
            window.history.replaceState({}, document.title, window.location.pathname);
          }
        }
      }

      initFriends({ loadAllData: loadAllData });

      initGroups({ loadAllData: loadAllData, switchTab: switchTab });
      initAuth({
        getUser: function () { return state.currentUser; },
        onSignedIn: onSignedIn,
        onSignedOut: function () { state.currentUser = null; state.myProfile = null; }
      });

      // --- NAVIGATION & TABS ---
      function switchTab(tab) {
        if (tab === state.activeTab && !document.getElementById('tab-' + tab).classList.contains('hidden')) return;
        var oldIdx = TAB_ORDER.indexOf(state.activeTab), newIdx = TAB_ORDER.indexOf(tab);
        var slideClass = newIdx >= oldIdx ? 'tab-slide-right' : 'tab-slide-left';
        state.activeTab = tab;
        document.querySelectorAll('.tab-panel').forEach(function (sec) {
          var isTarget = sec.id === 'tab-' + tab;
          sec.classList.remove('tab-slide-right', 'tab-slide-left');
          sec.classList.toggle('hidden', !isTarget);
          if (isTarget) { void sec.offsetWidth; sec.classList.add(slideClass); }
        });
        var isFriendsManage = tab === 'friends-manage';
        var isGroupsManage = tab === 'groups-manage';
        var isGroupDetail = tab === 'group-detail';

        document.querySelectorAll('.nav-btn, .mobile-nav-btn').forEach(function (btn) {
          var btnTab = btn.getAttribute('data-tab');
          if (btn.classList.contains('nav-btn')) {
            btn.classList.toggle('active-emerald', btnTab === (isGroupDetail ? 'groups' : tab));
          } else {
            btn.classList.toggle('active-emerald', btnTab === (isFriendsManage ? 'friends' : (isGroupDetail || isGroupsManage ? 'groups' : tab)));
          }
        });

        var plusBtn = document.getElementById('openFriendsManageBtn');
        if (plusBtn) plusBtn.classList.toggle('active-emerald', isFriendsManage);

        var grpPlusBtn = document.getElementById('openGroupsManageBtn');
        if (grpPlusBtn) grpPlusBtn.classList.toggle('active-emerald', isGroupsManage);

        if (tab === 'feed') renderFeed();
        if (tab === 'overview') renderOverview();
        if (tab === 'friends' || tab === 'friends-manage') renderFriendsTab();
        if (tab === 'settings') renderSettings();
        if (tab === 'groups') renderGroupsList();
        if (tab === 'group-detail' && state.activeGroupId) renderGroupDetail(state.activeGroupId);
      }
      document.querySelectorAll('[data-tab]').forEach(function (btn) {
        btn.addEventListener('click', function () { switchTab(btn.getAttribute('data-tab')); });
      });
      document.getElementById('openFriendsManageBtn').addEventListener('click', function () { switchTab('friends-manage'); });
      document.getElementById('openFriendsManageBtnMobile').addEventListener('click', function () { switchTab('friends-manage'); });
      document.getElementById('backToFriendsOverviewBtn').addEventListener('click', function () { switchTab('friends'); });

      document.getElementById('goToSettingsPlayersBtn').addEventListener('click', function () { switchTab('settings'); });
      document.getElementById('goToSettingsLocationsBtn').addEventListener('click', function () { switchTab('settings'); });

      function renderSettings() {
        document.getElementById('settingsPlayersList').innerHTML = state.players.length ? state.players.map(function (p) { return '<li class="flex items-center justify-between py-2.5 text-xs"><span class="font-medium text-zinc-200">' + escapeHtml(p) + '</span><button type="button" data-rm-player="' + escapeHtml(p) + '" class="rm-player text-zinc-500 hover:text-rose-300">Entfernen</button></li>'; }).join('') : '<li class="py-3 text-xs text-zinc-500">Noch keine Spieler angelegt.</li>';
        var countBadge = document.getElementById('primaryCountBadge');
        if (countBadge) { countBadge.textContent = state.primaryLocations.length + ' / ' + MAX_PRIMARY_LOCATIONS + ' Standard'; countBadge.className = 'rounded-full border px-2.5 py-0.5 text-[11px] font-medium tabular-nums ' + (state.primaryLocations.length > 0 ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-400'); }
        document.getElementById('settingsLocationsList').innerHTML = state.locations.length ? state.locations.map(function (l) {
          var isPrimary = state.primaryLocations.indexOf(l) !== -1;
          return '<li class="flex items-center justify-between gap-2 py-2.5 text-xs"><span class="truncate font-medium text-zinc-200">' + escapeHtml(l) + '</span><div class="flex shrink-0 items-center gap-2"><button type="button" data-toggle-primary="' + escapeHtml(l) + '" class="toggle-primary rounded-lg border px-2.5 py-1 text-[11px] font-medium ' + (isPrimary ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-400 hover:border-zinc-600 hover:text-zinc-200') + '">' + (isPrimary ? '★ Standard' : '☆ Als Standard') + '</button><button type="button" data-rm-loc="' + escapeHtml(l) + '" class="rm-loc text-zinc-500 hover:text-rose-300">Entfernen</button></div></li>';
        }).join('') : '<li class="py-3 text-xs text-zinc-500">Noch keine Anbieter angelegt.</li>';
        document.getElementById('settingsGamesList').innerHTML = state.games.map(function (g) { return '<li class="flex items-center justify-between py-2 text-xs"><span class="text-zinc-200">' + escapeHtml(g) + '</span><button type="button" data-rm-game="' + escapeHtml(g) + '" class="rm-game text-zinc-500 hover:text-rose-300">Entfernen</button></li>'; }).join('');
      }

      document.getElementById('addPlayerForm').addEventListener('submit', async function (e) {
        e.preventDefault(); var inp = document.getElementById('newPlayerInput'), name = (inp.value || '').trim();
        if (!name || !state.currentUser) return;
        if (state.players.indexOf(name) === -1) {
          var res = await sb.from('players').insert({ user_id: state.currentUser.id, name: name });
          if (res.error) { showToast('Fehler: ' + res.error.message); return; }
          state.players.push(name); if (!state.selectedPlayer) state.selectedPlayer = name;
        }
        inp.value = ''; renderPlayerChips(); syncPlayerFilter(); renderSettings(); showToast('Spieler hinzugefügt');
      });
      document.getElementById('settingsPlayersList').addEventListener('click', async function (e) {
        var btn = e.target.closest('.rm-player'); if (!btn || !state.currentUser) return;
        var name = btn.getAttribute('data-rm-player');
        await sb.from('players').delete().eq('user_id', state.currentUser.id).eq('name', name);
        state.players = state.players.filter(function (p) { return p !== name; });
        renderPlayerChips(); syncPlayerFilter(); renderSettings();
      });
      document.getElementById('addLocationForm').addEventListener('submit', async function (e) {
        e.preventDefault(); var inp = document.getElementById('newLocationInput'), loc = (inp.value || '').trim();
        if (!loc || !state.currentUser) return;
        if (state.locations.indexOf(loc) === -1) {
          var res = await sb.from('locations').insert({ user_id: state.currentUser.id, name: loc, is_primary: false });
          if (res.error) { showToast('Fehler: ' + res.error.message); return; }
          state.locations.push(loc); if (!state.selectedLocation) state.selectedLocation = loc;
        }
        inp.value = ''; renderLocationButtons(); syncLocationFilters(); renderSettings(); showToast('Anbieter hinzugefügt');
      });
      document.getElementById('settingsLocationsList').addEventListener('click', async function (e) {
        if (!state.currentUser) return;
        var tBtn = e.target.closest('.toggle-primary');
        if (tBtn) {
          var targetLoc = tBtn.getAttribute('data-toggle-primary'), idx = state.primaryLocations.indexOf(targetLoc), newVal = idx === -1;
          if (newVal && state.primaryLocations.length >= MAX_PRIMARY_LOCATIONS) { showToast('Maximal 3 Standard-Anbieter möglich'); return; }
          await sb.from('locations').update({ is_primary: newVal }).eq('user_id', state.currentUser.id).eq('name', targetLoc);
          if (newVal) state.primaryLocations.push(targetLoc); else state.primaryLocations.splice(idx, 1);
          renderLocationButtons(); renderSettings(); return;
        }
        var btn = e.target.closest('.rm-loc'); if (!btn) return;
        var loc = btn.getAttribute('data-rm-loc');
        await sb.from('locations').delete().eq('user_id', state.currentUser.id).eq('name', loc);
        state.locations = state.locations.filter(function (l) { return l !== loc; }); state.primaryLocations = state.primaryLocations.filter(function (l) { return l !== loc; });
        renderLocationButtons(); syncLocationFilters(); renderSettings();
      });
      document.getElementById('addGameForm').addEventListener('submit', async function (e) {
        e.preventDefault(); var inp = document.getElementById('newGameInput'), g = (inp.value || '').trim();
        if (!g || !state.currentUser) return;
        if (state.games.indexOf(g) === -1) { await sb.from('games').insert({ user_id: state.currentUser.id, name: g }); state.games.unshift(g); }
        inp.value = ''; renderSettings(); showToast('Spiel hinzugefügt');
      });
      document.getElementById('settingsGamesList').addEventListener('click', async function (e) {
        var btn = e.target.closest('.rm-game'); if (!btn || !state.currentUser) return;
        var g = btn.getAttribute('data-rm-game');
        await sb.from('games').delete().eq('user_id', state.currentUser.id).eq('name', g);
        state.games = state.games.filter(function (x) { return x !== g; }); renderSettings();
      });

      document.getElementById('dismissLocalBtn').addEventListener('click', function () { document.getElementById('localImportBanner').classList.add('hidden'); });
      document.getElementById('importLocalBtn').addEventListener('click', async function () {
        if (!state.currentUser) return;
        var uid = state.currentUser.id;
        var pList = safeReadLS(LS_PLAYERS, []), lList = safeReadLS(LS_LOCATIONS, []), primList = safeReadLS(LS_PRIMARY, []), gList = safeReadLS(LS_GAMES, []), eList = safeReadLS(LS_ENTRIES, []);
        if (pList.length) await sb.from('players').insert(pList.map(function (n) { return { user_id: uid, name: n }; }));
        if (lList.length) await sb.from('locations').insert(lList.map(function (n) { return { user_id: uid, name: n, is_primary: primList.indexOf(n) !== -1 }; }));
        if (gList.length) await sb.from('games').insert(gList.map(function (n) { return { user_id: uid, name: n }; }));
        if (eList.length) await sb.from('entries').insert(eList.map(function (x) { return { user_id: uid, player_name: x.player || 'Spieler', type: x.type || 'deposit', amount: roundCents(x.amount || 0), location_name: x.location || 'Anbieter', note: x.note || '', result: x.result !== null && x.result !== undefined ? roundCents(x.result) : null, split_group_id: x.splitGroupId || null, timestamp: x.timestamp || new Date().toISOString() }; }));
        document.getElementById('localImportBanner').classList.add('hidden');
        await loadAllData(); showToast('Alte Daten übernommen!');
      });

      document.getElementById('exportBackupBtn').addEventListener('click', function () {
        var blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), players: state.players, locations: state.locations, primaryLocations: state.primaryLocations, games: state.games, entries: state.entries }, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = 'trackkit-backup-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url); showToast('Backup exportiert');
      });
      var importBackupInput = document.getElementById('importBackupInput');
      document.getElementById('importBackupBtn').addEventListener('click', function () { importBackupInput.click(); });
      importBackupInput.addEventListener('change', function (e) {
        var file = e.target.files && e.target.files[0]; if (!file || !state.currentUser) return;
        var reader = new FileReader();
        reader.onload = async function () {
          try {
            var data = JSON.parse(String(reader.result || '{}'));
            if (!Array.isArray(data.entries)) { showToast('Ungültiges Format'); return; }
            var uid = state.currentUser.id;
            if (Array.isArray(data.players) && data.players.length) await sb.from('players').insert(data.players.map(function (n) { return { user_id: uid, name: n }; }));
            if (Array.isArray(data.locations) && data.locations.length) await sb.from('locations').insert(data.locations.map(function (n) { return { user_id: uid, name: n, is_primary: Array.isArray(data.primaryLocations) && data.primaryLocations.indexOf(n) !== -1 }; }));
            if (Array.isArray(data.games) && data.games.length) await sb.from('games').insert(data.games.map(function (n) { return { user_id: uid, name: n }; }));
            await sb.from('entries').insert(data.entries.map(function (x) { return { user_id: uid, player_name: x.player || 'Spieler', type: x.type || 'deposit', amount: roundCents(x.amount || 0), location_name: x.location || 'Anbieter', note: x.note || '', result: x.result !== null && x.result !== undefined ? roundCents(x.result) : null, split_group_id: x.splitGroupId || null, timestamp: x.timestamp || new Date().toISOString() }; }));
            await loadAllData(); showToast('Backup importiert');
          } catch (err) { showToast('Fehler beim Import'); }
        };
        reader.readAsText(file); importBackupInput.value = '';
      });
      document.getElementById('resetAllBtn').addEventListener('click', function () {
        openConfirm('Alle Cloud-Daten löschen?', 'Alle eigenen Einträge, Spieler, Anbieter und Spiele werden gelöscht.', async function () {
          if (!state.currentUser) return; var uid = state.currentUser.id;
          await Promise.all([sb.from('entries').delete().eq('user_id', uid), sb.from('players').delete().eq('user_id', uid), sb.from('locations').delete().eq('user_id', uid), sb.from('games').delete().eq('user_id', uid)]);
          await loadAllData(); showToast('Zurückgesetzt');
        });
      });

      document.querySelectorAll('.nav-btn, .mobile-nav-btn').forEach(function (btn) { btn.classList.toggle('active-emerald', btn.getAttribute('data-tab') === 'add'); });

      function applyLanguage() {
        document.documentElement.lang = currentLang;

        var btnDe = document.getElementById('langBtnDe');
        var btnEn = document.getElementById('langBtnEn');
        if (btnDe && btnEn) {
          btnDe.classList.toggle('active-emerald', currentLang === 'de');
          btnEn.classList.toggle('active-emerald', currentLang === 'en');
        }

        document.querySelectorAll('[data-i18n]').forEach(function (el) {
          el.textContent = t(el.getAttribute('data-i18n'));
        });

        translateStaticTexts();

        var el;
        if ((el = document.getElementById('modeSingleBtn'))) el.textContent = t('mode_single');
        if ((el = document.getElementById('modeSplitBtn'))) el.textContent = t('mode_split');
        if ((el = document.getElementById('submitEntryBtn'))) el.textContent = t('save');
        if ((el = document.getElementById('submitSplitBtn'))) el.textContent = t('save_split');
        if ((el = document.getElementById('logoutBtnDesktop'))) el.textContent = t('logout');
        var mobOut = document.querySelector('#logoutBtnMobile span:last-child');
        if (mobOut) mobOut.textContent = t('logout');

        var prefTitle = document.querySelector('#tab-preferences h2');
        var prefSub = document.querySelector('#tab-preferences > div > p');
        if (prefTitle) prefTitle.textContent = t('pref_title');
        if (prefSub) prefSub.textContent = t('pref_subtitle');
      }

      function setLanguage(lang) {
        saveLanguage(lang);
        applyLanguage();
        if (typeof renderFeed === 'function' && state.activeTab === 'feed') renderFeed();
        if (typeof renderOverview === 'function' && state.activeTab === 'overview') renderOverview();
        if (typeof renderFriendsTab === 'function' && (state.activeTab === 'friends' || state.activeTab === 'friends-manage')) renderFriendsTab();
        if (typeof renderSettings === 'function' && state.activeTab === 'settings') renderSettings();
        showToast(currentLang === 'en' ? 'Language set to English' : 'Sprache auf Deutsch gestellt');
      }

      var langBtnDeEl = document.getElementById('langBtnDe');
      var langBtnEnEl = document.getElementById('langBtnEn');
      if (langBtnDeEl) langBtnDeEl.addEventListener('click', function () { setLanguage('de'); });
      if (langBtnEnEl) langBtnEnEl.addEventListener('click', function () { setLanguage('en'); });

      function applyCurrency() {
        var sym = getCurrencySymbol();

        // Aktiven Button markieren
        document.querySelectorAll('.currency-btn').forEach(function (btn) {
          btn.classList.toggle('active-emerald', btn.getAttribute('data-currency-btn') === currentCurrency);
        });

        // Alle €-Symbole in Eingabefeldern & Presets aktualisieren
        document.querySelectorAll('.quick-amt').forEach(function (btn) {
          var preset = btn.getAttribute('data-preset');
          if (preset) btn.textContent = preset + ' ' + sym;
        });
        document.querySelectorAll('.split-quick-amt').forEach(function (btn) {
          var preset = btn.getAttribute('data-split-preset');
          if (preset) btn.textContent = preset + ' ' + sym;
        });

        var zeroBtn = document.getElementById('resultZeroBtn');
        var splitZeroBtn = document.getElementById('splitResultZeroBtn');
        if (zeroBtn) zeroBtn.textContent = '0 ' + sym;
        if (splitZeroBtn) splitZeroBtn.textContent = '0 ' + sym;

        // Kleine €-Spans neben den Input-Feldern
        document.querySelectorAll('span').forEach(function (sp) {
          var txt = sp.textContent.trim();
          if (txt === '€' || txt === '$' || txt === '£' || txt === 'CHF') {
            if (sp.classList.contains('pointer-events-none')) {
              sp.textContent = sym;
            }
          }
        });

        // Ansichten neu rendern, damit alle Beträge & Graphen aktualisiert werden
        if (typeof renderFeed === 'function') renderFeed();
        if (typeof renderOverview === 'function') renderOverview();
        if (typeof renderFriendsTab === 'function') renderFriendsTab();
        if (typeof renderSplitSliders === 'function') renderSplitSliders();
      }

      document.querySelectorAll('.currency-btn').forEach(function (btn) {
        btn.addEventListener('click', function () {
          saveCurrency(btn.getAttribute('data-currency-btn'));
          applyCurrency();
          showToast((currentLang === 'en' ? 'Currency set to ' : 'Währung auf ') + currentCurrency);
        });
      });

      // --- PRIVATSPHÄRE-MODUS (BLUR) ---
      var LS_PRIVACY = 'trackkit_privacy_blur_v1';
      var privacyBlurEnabled = Boolean(safeReadLS(LS_PRIVACY, false));

      function applyPrivacyBlur() {
        document.body.classList.toggle('privacy-blur', privacyBlurEnabled);
        var btn = document.getElementById('privacyBlurToggle');
        if (btn) {
          btn.classList.toggle('active-emerald', privacyBlurEnabled);
          btn.textContent = privacyBlurEnabled
            ? (currentLang === 'en' ? 'On' : 'An')
            : (currentLang === 'en' ? 'Off' : 'Aus');
        }
      }

      var privacyBtnEl = document.getElementById('privacyBlurToggle');
      if (privacyBtnEl) {
        privacyBtnEl.addEventListener('click', function () {
          privacyBlurEnabled = !privacyBlurEnabled;
          try { localStorage.setItem(LS_PRIVACY, JSON.stringify(privacyBlurEnabled)); } catch (e) {}
          applyPrivacyBlur();
          showToast(
            privacyBlurEnabled
              ? (currentLang === 'en' ? 'Privacy mode enabled' : 'Privatsphäre-Modus aktiviert')
              : (currentLang === 'en' ? 'Privacy mode disabled' : 'Privatsphäre-Modus deaktiviert')
          );
        });
      }

      applyPrivacyBlur();
      applyLanguage();
      applyCurrency();
    });
