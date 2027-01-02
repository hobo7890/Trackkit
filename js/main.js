import { initRefresh } from './refresh.js';
import { ensureProfile, initAuth } from './auth.js';
import { renderPlayerChips, renderLocationButtons } from './entry.js';
import { initFeed, renderFeed } from './feed.js';
import { syncLocationFilters, syncPlayerFilter } from './filters.js';
import { initFriends, renderFriendsTab } from './friends.js';
import { currentLang, currentCurrency, saveLanguage, saveCurrency, t, translateStaticTexts, getCurrencySymbol } from './i18n.js';
import { initSettings, checkLocalImportBanner, renderSettings } from './settings.js';
import { initSplit, renderSplitSliders, restoreEntryMode, resetEntryMode, syncTripMode, refreshSplit } from './split.js';
import { DEFAULT_GAMES, MAX_PRIMARY_LOCATIONS, state } from './state.js';
import { renderOverview } from './stats.js';
import { sb } from './supabase.js';
import { initGroups, loadGroups, renderGroupsList, renderGroupDetail, askGroupModeIfMissing, renderQuickTrip } from './trips.js';
import { safeReadLS, showToast } from './utils.js';

    document.addEventListener('DOMContentLoaded', function () {
      'use strict';



      var TAB_ORDER = ['add', 'feed', 'overview', 'friends', 'friends-manage', 'groups', 'groups-manage', 'group-detail', 'settings', 'preferences'];






      var LS_TAB = 'trackkit_last_tab_v1';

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
            parentId: row.parent_entry_id || null,
            gameType: row.game_type || '',
            gameName: row.game_name || '',
            rouletteNumbers: row.roulette_numbers || [],
            tripSummaryGroupId: row.trip_summary_group_id || null,
            isOverBudget: Boolean(row.is_over_budget),
            timestamp: row.timestamp
          };
        });

        state.entries = allEntries.filter(function (x) { return x.userId === uid; });
        state.friendEntries = allEntries.filter(function (x) { return x.userId !== uid; });

        // Geteilte Splits (Schlüssel wie split_group_id der Einträge)
        var [sRes, slRes] = await Promise.all([
          sb.from('shared_splits').select('*'),
          sb.rpc('visible_split_slots').order('position')
        ]);
        state.sharedSplits = {};
        (sRes.data || []).forEach(function (s) {
          s.slots = (slRes.data || []).filter(function (x) { return x.split_id === s.id; });
          state.sharedSplits['sh_' + s.id] = s;
        });

        // Eine bestehende Auswahl bleibt erhalten
        if (state.players.indexOf(state.selectedPlayer) === -1) state.selectedPlayer = state.players[0] || '';
        if (state.locations.indexOf(state.selectedLocation) === -1) state.selectedLocation = state.primaryLocations[0] || state.locations[0] || '';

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

      async function onSignedIn(user) {
        state.currentUser = user;
        state.myProfile = await ensureProfile(user);
        var displayName = state.myProfile.display_name || user.email.split('@')[0];
        document.getElementById('sidebarUserName').textContent = displayName;
        document.getElementById('mobileUserName').textContent = displayName;
        document.getElementById('displayNameInput').value = displayName;
        document.getElementById('myFriendCodeDisplay').textContent = state.myProfile.friend_code || 'TRK-------';
        authScreen.classList.add('hidden');
        document.getElementById('bootScreen').classList.add('hidden');
        appShell.classList.remove('hidden');

        // Zuletzt geöffneten Tab dieses Accounts wiederherstellen
        var saved = safeReadLS(LS_TAB, null);
        var lastTab = saved && saved.user === user.id && TAB_ORDER.indexOf(saved.tab) !== -1 ? saved.tab : 'add';
        // Eine Trip-Ansicht braucht zuerst die Daten, bis dahin die Trip-Liste
        switchTab(lastTab === 'group-detail' ? 'groups' : lastTab);
        await loadAllData();
        restoreEntryMode();
        if (lastTab === 'group-detail' && state.activeTab === 'groups' &&
            state.userGroups.some(function (g) { return g.id === saved.group; })) {
          state.activeGroupId = saved.group;
          switchTab('group-detail');
        }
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
            showToast('Link ungültig oder abgelaufen', true);
            window.history.replaceState({}, document.title, window.location.pathname);
          }
        }
      }

      initFriends({ loadAllData: loadAllData });

      initGroups({ loadAllData: loadAllData, switchTab: switchTab, onGroupsLoaded: syncTripMode });
      initSettings({ loadAllData: loadAllData });
      initFeed({ switchTab: switchTab, loadAllData: loadAllData });
      initSplit({ loadAllData: loadAllData, renderQuickTrip: renderQuickTrip });
      initRefresh({ loadAllData: loadAllData });
      initAuth({
        getUser: function () { return state.currentUser; },
        onSignedIn: onSignedIn,
        onSignedOut: function () {
          state.currentUser = null; state.myProfile = null;
          resetEntryMode();
          try { localStorage.removeItem(LS_TAB); } catch (e) {}
          switchTab('add');
        }
      });

      // --- NAVIGATION & TABS ---
      function switchTab(tab) {
        if (tab === state.activeTab && !document.getElementById('tab-' + tab).classList.contains('hidden')) return;
        var oldIdx = TAB_ORDER.indexOf(state.activeTab), newIdx = TAB_ORDER.indexOf(tab);
        var slideClass = newIdx >= oldIdx ? 'tab-slide-right' : 'tab-slide-left';
        state.activeTab = tab;
        if (state.currentUser) {
          try { localStorage.setItem(LS_TAB, JSON.stringify({ user: state.currentUser.id, tab: tab, group: state.activeGroupId })); } catch (e) {}
        }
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

        // Aktiven Knopf in der Handy-Leiste sichtbar machen
        var activeMobileBtn = document.querySelector('.mobile-nav-btn.active-emerald');
        if (activeMobileBtn) activeMobileBtn.scrollIntoView({ behavior: 'smooth', inline: 'nearest', block: 'nearest' });

        if (tab === 'add') refreshSplit();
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
      document.getElementById('splitGoToSettingsPlayersBtn').addEventListener('click', function () { switchTab('settings'); });
      document.getElementById('splitGoToSettingsLocationsBtn').addEventListener('click', function () { switchTab('settings'); });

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

      function syncDatePlaceholders() {
        var ph = currentLang === 'en' ? 'dd/mm/yyyy' : 'tt.mm.jjjj';
        ['entryDate', 'splitDate', 'recordDate'].forEach(function (id) {
          var inp = document.getElementById(id);
          var txt = document.getElementById(id + 'Text');
          if (inp && txt && !inp.value) txt.textContent = ph;
        });
      }

      function setLanguage(lang) {
        saveLanguage(lang);
        applyLanguage();
        syncDatePlaceholders();
        if (typeof renderGroupsList === 'function' && state.activeTab === 'groups') renderGroupsList();
        if (typeof renderGroupDetail === 'function' && state.activeTab === 'group-detail' && state.activeGroupId) renderGroupDetail(state.activeGroupId);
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
