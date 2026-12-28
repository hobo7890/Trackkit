import { ensureProfile, initAuth } from './auth.js';
import { getAllGames, matchesTimeFilter, isPrivateOrCompletedTripEntry } from './filters.js';
import { initFriends, renderFriendsTab } from './friends.js';
import { initGroups, loadGroups, renderGroupsList, renderGroupDetail, askGroupModeIfMissing } from './trips.js';
import { currentLang, currentCurrency, saveLanguage, saveCurrency, t, translateStaticTexts, getCurrencySymbol, formatEur, formatSignedEur } from './i18n.js';
import { DEFAULT_GAMES, state } from './state.js';
import { renderOverview } from './stats.js';
import { sb } from './supabase.js';
import { openConfirm } from './ui.js';
import { safeReadLS, roundCents, formatDateTime, escapeHtml, showToast } from './utils.js';

    document.addEventListener('DOMContentLoaded', function () {
      'use strict';


      var LS_PLAYERS = 'sessionlog_players_v1';
      var LS_LOCATIONS = 'sessionlog_locations_v2';
      var LS_PRIMARY = 'sessionlog_primary_locations_v1';
      var LS_GAMES = 'sessionlog_games_v1';
      var LS_ENTRIES = 'sessionlog_entries_v1';

      var TAB_ORDER = ['add', 'feed', 'overview', 'friends', 'friends-manage', 'groups', 'groups-manage', 'group-detail', 'settings', 'preferences'];      var MAX_PRIMARY_LOCATIONS = 3;


      var selectedPlayer = '';
      var selectedAmount = null;
      var selectedLocation = '';
      var moreLocationsOpen = false;
      var inlineLocOpen = false;




      var authScreen = document.getElementById('authScreen');
      var appShell = document.getElementById('appShell');

      var playerChipsEl = document.getElementById('playerChips');
      var noPlayersHintEl = document.getElementById('noPlayersHint');
      var entryPlayerInput = document.getElementById('entryPlayer');
      var entryAmountInput = document.getElementById('entryAmount');
      var entryLocationInput = document.getElementById('entryLocation');
      var entryNoteInput = document.getElementById('entryNote');
      var entryResultInput = document.getElementById('entryResult');
      var resultZeroBtn = document.getElementById('resultZeroBtn');
      var entryForm = document.getElementById('entryForm');
      var noLocationsHintEl = document.getElementById('noLocationsHint');
      var primaryLocationBtnsEl = document.getElementById('primaryLocationBtns');
      var secondaryLocationsBoxEl = document.getElementById('secondaryLocationsBox');
      var secondaryLocationChipsEl = document.getElementById('secondaryLocationChips');
      var toggleMoreLocationsBtn = document.getElementById('toggleMoreLocationsBtn');
      var toggleMoreLocationsLabel = document.getElementById('toggleMoreLocationsLabel');
      var toggleMoreLocationsChevron = document.getElementById('toggleMoreLocationsChevron');
      var inlineLocBoxEl = document.getElementById('inlineLocBox');
      var inlineLocInput = document.getElementById('inlineLocInput');
      var inlineLocSaveBtn = document.getElementById('inlineLocSaveBtn');
      var gameSuggestionsBox = document.getElementById('gameSuggestionsBox');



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

        selectedPlayer = state.players[0] || '';
        selectedLocation = state.primaryLocations[0] || state.locations[0] || '';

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

      function renderPlayerChips() {
        if (!state.players.length) { playerChipsEl.innerHTML = ''; noPlayersHintEl.classList.remove('hidden'); selectedPlayer = ''; entryPlayerInput.value = ''; return; }
        noPlayersHintEl.classList.add('hidden');
        if (!selectedPlayer || state.players.indexOf(selectedPlayer) === -1) selectedPlayer = state.players[0];
        entryPlayerInput.value = selectedPlayer;
        playerChipsEl.innerHTML = state.players.map(function (p) {
          var active = p === selectedPlayer ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-300 hover:border-zinc-600';
          return '<button type="button" data-player="' + escapeHtml(p) + '" class="player-chip rounded-xl border px-3.5 py-2 text-xs font-semibold ' + active + '">' + escapeHtml(p) + '</button>';
        }).join('');
      }
      playerChipsEl.addEventListener('click', function (e) {
        var btn = e.target.closest('.player-chip');
        if (btn) { selectedPlayer = btn.getAttribute('data-player'); renderPlayerChips(); }
      });

      function isSportsbookLocation(locName) {
        return /sportwetten/i.test(String(locName || ''));
      }

      var selectedBetType = 'Einzelwette';

      var sportsResultMode = ''; // '' | 'zero' | 'cashout' | 'win'

      function getEffectiveBetOdds() {
        var inp = document.getElementById('entryOdds');
        var val = parseFloat(inp && inp.value);
        if (!isNaN(val) && val >= 1.01) return val;
        return 2.00;
      }

      function clearOddsError() {
        var oddsInp = document.getElementById('entryOdds');
        var oddsPill = oddsInp ? oddsInp.closest('.rounded-full') : null;
        if (oddsPill) {
          oddsPill.classList.remove('border-rose-500', 'ring-1', 'ring-rose-500/50');
          oddsPill.classList.add('border-zinc-800');
        }
      }

      function getPotentialPayout() {
        var amt = parseFloat(entryAmountInput && entryAmountInput.value);
        if (isNaN(amt) || amt <= 0) return null;
        return roundCents(amt * getEffectiveBetOdds());
      }

      function syncSportsResultButtons() {
        var zeroBtn = document.getElementById('sportsZeroBtn');
        var cashoutBtn = document.getElementById('sportsCashoutBtn');
        var winBtn = document.getElementById('sportsWinBtn');
        var payout = getPotentialPayout();

        if (winBtn) {
          winBtn.textContent = payout !== null
            ? (currentLang === 'en' ? 'Win: ' : 'Gewinn: ') + formatEur(payout)
            : (currentLang === 'en' ? 'Win: –' : 'Gewinn: –');
        }
        if (zeroBtn) zeroBtn.classList.toggle('active-red', sportsResultMode === 'zero');
        if (cashoutBtn) cashoutBtn.classList.toggle('active-emerald', sportsResultMode === 'cashout');
        if (winBtn) winBtn.classList.toggle('active-emerald', sportsResultMode === 'win');
      }

      function syncEntryNoteFieldLabel(locName) {
        var isSports = isSportsbookLocation(locName);
        var labelEl = document.querySelector('label[for="entryNote"]');
        var inputEl = document.getElementById('entryNote');
        var betWrap = document.getElementById('betTypeWrap');
        var oddsWrap = document.getElementById('betOddsWrap');
        var resultSectionWrap = document.getElementById('resultSectionWrap');
        var stdResWrap = document.getElementById('standardResultWrap');
        var sportsResWrap = document.getElementById('sportsResultButtonsWrap');

        var bottomGrid = document.getElementById('entryBottomGrid');
        var noteWrap = document.getElementById('noteAutocompleteWrap');
        if (bottomGrid) {
          bottomGrid.classList.toggle('md:grid-cols-2', !isSports);
          bottomGrid.classList.toggle('md:grid-cols-1', isSports);
        }
        if (noteWrap) {
          noteWrap.classList.toggle('md:col-span-2', isSports);
          noteWrap.classList.toggle('flex', isSports);
          noteWrap.classList.toggle('flex-col', isSports);
          noteWrap.classList.toggle('items-center', isSports);
          noteWrap.classList.toggle('w-full', isSports);
        }
        if (labelEl) {
          labelEl.textContent = isSports ? 'Wette' : 'Spiel';
          labelEl.classList.toggle('w-full', isSports);
          labelEl.classList.toggle('text-left', isSports);
          labelEl.classList.remove('text-center');
        }
        if (inputEl) {
          inputEl.placeholder = isSports
            ? 'Optional: z.B. Champions League, Bundesliga, WM, Fußball…'
            : (currentLang === 'en' ? 'e.g. Blackjack, Book of Ra, Slots…' : 'z.B. Blackjack, Book of Ra, Slots…');
          inputEl.classList.toggle('text-center', isSports);
          inputEl.classList.toggle('max-w-xl', isSports);
          inputEl.classList.toggle('mx-auto', isSports);
        }
        if (betWrap) betWrap.classList.toggle('hidden', !isSports);
        if (oddsWrap) oddsWrap.classList.toggle('hidden', !isSports);
        if (resultSectionWrap) {
          resultSectionWrap.classList.toggle('hidden', isSports);
          if (isSports) {
            entryResultInput.value = '';
            sportsResultMode = '';
            syncResultZeroButton();
          }
        }
        if (stdResWrap) stdResWrap.classList.toggle('hidden', isSports);
        if (sportsResWrap) sportsResWrap.classList.toggle('hidden', !isSports);
        if (isSports) syncSportsResultButtons();

        var submitBtn = document.getElementById('submitEntryBtn');
        if (submitBtn) {
          submitBtn.textContent = isSports ? 'Platzieren' : 'Speichern';
        }
      }

      var sportsZeroBtn = document.getElementById('sportsZeroBtn');
      var sportsCashoutBtn = document.getElementById('sportsCashoutBtn');
      var sportsWinBtn = document.getElementById('sportsWinBtn');

      if (sportsZeroBtn) {
        sportsZeroBtn.addEventListener('click', function () {
          if (sportsResultMode === 'zero') {
            sportsResultMode = '';
            entryResultInput.value = '';
          } else {
            sportsResultMode = 'zero';
            entryResultInput.value = '0';
          }
          syncSportsResultButtons();
        });
      }

      if (sportsCashoutBtn) {
        sportsCashoutBtn.addEventListener('click', function () {
          if (sportsResultMode === 'cashout') {
            sportsResultMode = '';
            entryResultInput.value = '';
          } else {
            sportsResultMode = 'cashout';
            entryResultInput.value = '';
          }
          syncSportsResultButtons();
        });
      }

      if (sportsWinBtn) {
        sportsWinBtn.addEventListener('click', function () {
          var payout = getPotentialPayout();
          if (payout === null) {
            showToast('Bitte zuerst Einsatz eingeben');
            return;
          }
          if (sportsResultMode === 'win') {
            sportsResultMode = '';
            entryResultInput.value = '';
          } else {
            sportsResultMode = 'win';
            entryResultInput.value = String(payout.toFixed(2));
          }
          syncSportsResultButtons();
        });
      }

      entryAmountInput.addEventListener('input', syncSportsResultButtons);
      document.addEventListener('input', function (e) {
        if (e.target && e.target.id === 'entryOdds') {
          clearOddsError();
          syncSportsResultButtons();
        }
      });
      document.addEventListener('click', function (e) {
        if (e.target && (e.target.closest('.odds-digit-btn') || e.target.closest('#oddsClearBtn') || e.target.closest('.quick-amt'))) {
          syncSportsResultButtons();
        }
      });

      function addBetOddsDelta(delta) {
        var inp = document.getElementById('entryOdds');
        if (!inp) return;
        var current = parseFloat(inp.value);
        if (isNaN(current)) current = 2.00;
        var next = Math.max(1.01, Math.round((current + delta) * 100) / 100);
        inp.value = next.toFixed(2);
      }

      var betOddsWrapEl = document.getElementById('betOddsWrap');
      if (betOddsWrapEl) {
        betOddsWrapEl.addEventListener('click', function (e) {
          var btn = e.target.closest('.odds-digit-btn');
          if (!btn) return;
          var delta = parseFloat(btn.getAttribute('data-odds-delta'));
          if (!isNaN(delta)) {
            addBetOddsDelta(delta);
            clearOddsError();
          }
        });
      }

      var oddsClearBtn = document.getElementById('oddsClearBtn');
      if (oddsClearBtn) {
        oddsClearBtn.addEventListener('click', function () {
          var inp = document.getElementById('entryOdds');
          if (inp) inp.value = '';
        });
      }

      var betTypeWrapEl = document.getElementById('betTypeWrap');
      if (betTypeWrapEl) {
        betTypeWrapEl.addEventListener('click', function (e) {
          var btn = e.target.closest('.bet-type-btn');
          if (!btn) return;
          selectedBetType = btn.getAttribute('data-bet-type') || 'Einzelwette';
          var hiddenInp = document.getElementById('entryBetType');
          if (hiddenInp) hiddenInp.value = selectedBetType;
          betTypeWrapEl.querySelectorAll('.bet-type-btn').forEach(function (b) {
            b.classList.toggle('active-emerald', b === btn);
          });
        });
      }

      var splitSelectedBetType = 'Einzelwette';
      var splitSportsResultMode = ''; // '' | 'zero' | 'cashout' | 'win'

      function clearSplitOddsError() {
        var oddsInp = document.getElementById('splitOdds');
        var oddsPill = oddsInp ? oddsInp.closest('.rounded-full') : null;
        if (oddsPill) {
          oddsPill.classList.remove('border-rose-500', 'ring-1', 'ring-rose-500/50');
          oddsPill.classList.add('border-zinc-800');
        }
      }

      function getSplitPotentialPayout() {
        var amt = parseFloat(document.getElementById('splitTotalAmount')?.value);
        var oddsInp = document.getElementById('splitOdds');
        var oddsVal = parseFloat(oddsInp && oddsInp.value);
        var effOdds = (!isNaN(oddsVal) && oddsVal >= 1.01) ? oddsVal : 2.00;
        if (isNaN(amt) || amt <= 0) return null;
        return roundCents(amt * effOdds);
      }

      function syncSplitSportsResultButtons() {
        var winBtn = document.getElementById('splitSportsWinBtn');
        var zeroBtn = document.getElementById('splitSportsZeroBtn');
        var cashoutBtn = document.getElementById('splitSportsCashoutBtn');
        var payout = getSplitPotentialPayout();
        if (winBtn) {
          winBtn.textContent = payout !== null
            ? (currentLang === 'en' ? 'Win: ' : 'Gewinn: ') + formatEur(payout)
            : (currentLang === 'en' ? 'Win: –' : 'Gewinn: –');
        }
        if (zeroBtn) zeroBtn.classList.toggle('active-red', splitSportsResultMode === 'zero');
        if (cashoutBtn) cashoutBtn.classList.toggle('active-emerald', splitSportsResultMode === 'cashout');
        if (winBtn) winBtn.classList.toggle('active-emerald', splitSportsResultMode === 'win');
      }

      function syncSplitNoteFieldLabel(locName) {
        var isSports = isSportsbookLocation(locName);
        var labelEl = document.querySelector('label[for="splitNote"]');
        var inputEl = document.getElementById('splitNote');
        var betWrap = document.getElementById('splitBetTypeWrap');
        var oddsWrap = document.getElementById('splitBetOddsWrap');
        var resSec = document.getElementById('splitResultSectionWrap');
        var stdRes = document.getElementById('splitStandardResultWrap');
        var sportsRes = document.getElementById('splitSportsResultButtonsWrap');
        var bottomGrid = document.getElementById('splitBottomGrid');
        var noteWrap = document.getElementById('splitNoteAutocompleteWrap');
        var resInp = document.getElementById('splitTotalResult');
        var submitBtn = document.getElementById('submitSplitBtn');

        if (bottomGrid) {
          bottomGrid.classList.toggle('md:grid-cols-2', !isSports);
          bottomGrid.classList.toggle('md:grid-cols-1', isSports);
        }
        if (noteWrap) {
          noteWrap.classList.toggle('md:col-span-2', isSports);
          noteWrap.classList.toggle('flex', isSports);
          noteWrap.classList.toggle('flex-col', isSports);
          noteWrap.classList.toggle('items-center', isSports);
          noteWrap.classList.toggle('w-full', isSports);
        }
        if (labelEl) {
          labelEl.textContent = isSports ? 'Wette' : 'Spiel';
          labelEl.classList.toggle('w-full', isSports);
          labelEl.classList.toggle('text-left', isSports);
        }
        if (inputEl) {
          inputEl.placeholder = isSports
            ? 'Optional: z.B. Champions League, Bundesliga, WM, Fußball…'
            : (currentLang === 'en' ? 'e.g. Blackjack, Book of Ra…' : 'z.B. Blackjack, Book of Ra…');
          inputEl.classList.toggle('text-center', isSports);
          inputEl.classList.toggle('max-w-xl', isSports);
          inputEl.classList.toggle('mx-auto', isSports);
        }
        if (betWrap) betWrap.classList.toggle('hidden', !isSports);
        if (oddsWrap) oddsWrap.classList.toggle('hidden', !isSports);
        if (resSec) {
          resSec.classList.toggle('hidden', isSports);
          if (isSports && resInp) {
            resInp.value = '';
            splitSportsResultMode = '';
          }
        }
        if (stdRes) stdRes.classList.toggle('hidden', isSports);
        if (sportsRes) sportsRes.classList.toggle('hidden', !isSports);
        if (isSports) syncSplitSportsResultButtons();
        if (submitBtn) submitBtn.textContent = isSports ? 'Platzieren' : 'Split speichern';
      }

      var splitBetTypeWrapEl = document.getElementById('splitBetTypeWrap');
      if (splitBetTypeWrapEl) {
        splitBetTypeWrapEl.addEventListener('click', function (e) {
          var btn = e.target.closest('.split-bet-type-btn');
          if (!btn) return;
          splitSelectedBetType = btn.getAttribute('data-split-bet-type') || 'Einzelwette';
          splitBetTypeWrapEl.querySelectorAll('.split-bet-type-btn').forEach(function (b) {
            b.classList.toggle('active-emerald', b === btn);
          });
        });
      }

      var splitOddsWrapEl = document.getElementById('splitBetOddsWrap');
      if (splitOddsWrapEl) {
        splitOddsWrapEl.addEventListener('click', function (e) {
          var btn = e.target.closest('.split-odds-digit-btn');
          if (!btn) return;
          var delta = parseFloat(btn.getAttribute('data-split-odds-delta'));
          var inp = document.getElementById('splitOdds');
          if (isNaN(delta) || !inp) return;
          var cur = parseFloat(inp.value);
          if (isNaN(cur)) cur = 2.00;
          inp.value = Math.max(1.01, Math.round((cur + delta) * 100) / 100).toFixed(2);
          clearSplitOddsError();
          syncSplitSportsResultButtons();
        });
      }
      var splitOddsClearBtn = document.getElementById('splitOddsClearBtn');
      if (splitOddsClearBtn) {
        splitOddsClearBtn.addEventListener('click', function () {
          var inp = document.getElementById('splitOdds');
          if (inp) inp.value = '';
          clearSplitOddsError();
          syncSplitSportsResultButtons();
        });
      }
      document.addEventListener('input', function (e) {
        if (e.target && (e.target.id === 'splitOdds' || e.target.id === 'splitTotalAmount')) {
          if (e.target.id === 'splitOdds') clearSplitOddsError();
          syncSplitSportsResultButtons();
        }
      });

      var splitSportsZeroBtn = document.getElementById('splitSportsZeroBtn');
      var splitSportsCashoutBtn = document.getElementById('splitSportsCashoutBtn');
      var splitSportsWinBtn = document.getElementById('splitSportsWinBtn');
      if (splitSportsZeroBtn) {
        splitSportsZeroBtn.addEventListener('click', function () {
          var resInp = document.getElementById('splitTotalResult');
          splitSportsResultMode = splitSportsResultMode === 'zero' ? '' : 'zero';
          if (resInp) resInp.value = splitSportsResultMode === 'zero' ? '0' : '';
          syncSplitSportsResultButtons();
        });
      }
      if (splitSportsCashoutBtn) {
        splitSportsCashoutBtn.addEventListener('click', function () {
          var resInp = document.getElementById('splitTotalResult');
          splitSportsResultMode = splitSportsResultMode === 'cashout' ? '' : 'cashout';
          if (resInp) resInp.value = '';
          syncSplitSportsResultButtons();
        });
      }
      if (splitSportsWinBtn) {
        splitSportsWinBtn.addEventListener('click', function () {
          var payout = getSplitPotentialPayout();
          if (payout === null) { showToast('Bitte zuerst Gesamtbetrag eingeben'); return; }
          var resInp = document.getElementById('splitTotalResult');
          splitSportsResultMode = splitSportsResultMode === 'win' ? '' : 'win';
          if (resInp) resInp.value = splitSportsResultMode === 'win' ? String(payout.toFixed(2)) : '';
          syncSplitSportsResultButtons();
        });
      }

      function renderLocationButtons() {
        if (!state.locations.length) {
          noLocationsHintEl.classList.remove('hidden'); primaryLocationBtnsEl.classList.add('hidden'); primaryLocationBtnsEl.innerHTML = '';
          toggleMoreLocationsBtn.classList.add('hidden'); secondaryLocationsBoxEl.classList.add('hidden'); selectedLocation = ''; entryLocationInput.value = ''; return;
        }
        noLocationsHintEl.classList.add('hidden');
        if (!selectedLocation || state.locations.indexOf(selectedLocation) === -1) selectedLocation = state.primaryLocations[0] || state.locations[0] || '';
        entryLocationInput.value = selectedLocation;
        syncEntryNoteFieldLabel(selectedLocation);
        var activePrimaries = state.primaryLocations.filter(function (l) { return state.locations.indexOf(l) !== -1; }).slice(0, MAX_PRIMARY_LOCATIONS);
        if (activePrimaries.length > 0) {
          primaryLocationBtnsEl.classList.remove('hidden');
          var cols = activePrimaries.length === 2 ? 'grid-cols-2' : (activePrimaries.length >= 3 ? 'grid-cols-3' : 'grid-cols-1');
          primaryLocationBtnsEl.className = 'grid gap-2.5 ' + cols + ' md:flex md:flex-wrap md:justify-center md:gap-2';
          primaryLocationBtnsEl.innerHTML = activePrimaries.map(function (loc) {
            var active = loc === selectedLocation ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-200 hover:border-zinc-600';
            return '<button type="button" data-loc="' + escapeHtml(loc) + '" class="loc-btn truncate rounded-xl border px-2 py-3 text-center text-sm font-semibold md:px-5 md:py-2 md:text-xs ' + active + '">' + escapeHtml(loc) + '</button>';
          }).join('');
        } else { primaryLocationBtnsEl.classList.add('hidden'); primaryLocationBtnsEl.innerHTML = ''; }
        var extraLocs = state.locations.filter(function (l) { return activePrimaries.indexOf(l) === -1; });
        if (activePrimaries.length === 0) { toggleMoreLocationsBtn.classList.add('hidden'); secondaryLocationsBoxEl.classList.remove('hidden'); }
        else {
          toggleMoreLocationsBtn.classList.remove('hidden');
          secondaryLocationsBoxEl.classList.toggle('hidden', !moreLocationsOpen);
          toggleMoreLocationsChevron.style.transform = moreLocationsOpen ? 'rotate(180deg)' : '';
          toggleMoreLocationsLabel.textContent = moreLocationsOpen ? 'Weniger' : 'Mehr';
        }
        secondaryLocationChipsEl.innerHTML = extraLocs.map(function (loc) {
          var active = loc === selectedLocation ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-300 hover:border-zinc-600';
          return '<button type="button" data-loc="' + escapeHtml(loc) + '" class="loc-btn rounded-xl border px-3 py-1.5 text-xs font-medium ' + active + '">' + escapeHtml(loc) + '</button>';
        }).join('') + '<button type="button" id="openInlineLocBtn" class="rounded-xl border border-dashed border-zinc-700 bg-[#0a0a0c] px-3 py-1.5 text-xs font-medium text-zinc-400 hover:border-emerald-500 hover:text-emerald-300">+ Anbieter</button>';
        inlineLocBoxEl.classList.toggle('hidden', !inlineLocOpen);
      }

      function handleLocationClick(e) {
        var openBtn = e.target.closest('#openInlineLocBtn');
        if (openBtn) { inlineLocOpen = !inlineLocOpen; renderLocationButtons(); if (inlineLocOpen) inlineLocInput.focus(); return; }
        var btn = e.target.closest('.loc-btn');
        if (btn) { selectedLocation = btn.getAttribute('data-loc'); renderLocationButtons(); }
      }
      primaryLocationBtnsEl.addEventListener('click', handleLocationClick);
      secondaryLocationChipsEl.addEventListener('click', handleLocationClick);
      toggleMoreLocationsBtn.addEventListener('click', function () { moreLocationsOpen = !moreLocationsOpen; renderLocationButtons(); });
      inlineLocSaveBtn.addEventListener('click', async function () {
        var val = (inlineLocInput.value || '').trim();
        if (!val || !state.currentUser) return;
        if (state.locations.indexOf(val) === -1) {
          var res = await sb.from('locations').insert({ user_id: state.currentUser.id, name: val, is_primary: false });
          if (res.error) { showToast('Fehler beim Speichern'); return; }
          state.locations.push(val);
        }
        selectedLocation = val; inlineLocInput.value = ''; inlineLocOpen = false;
        renderLocationButtons(); syncLocationFilters(); showToast('Anbieter hinzugefügt');
      });

      function syncPresetButtons() {
        document.querySelectorAll('.quick-amt').forEach(function (btn) { btn.classList.toggle('active-emerald', selectedAmount === Number(btn.getAttribute('data-preset'))); });
      }
      document.querySelectorAll('.quick-amt').forEach(function (btn) {
        btn.addEventListener('click', function () { selectedAmount = Number(btn.getAttribute('data-preset')); entryAmountInput.value = String(selectedAmount); syncPresetButtons(); });
      });
      entryAmountInput.addEventListener('input', function () { var v = parseFloat(entryAmountInput.value); selectedAmount = isNaN(v) ? null : v; syncPresetButtons(); });
      function syncResultZeroButton() { resultZeroBtn.classList.toggle('active-red', entryResultInput.value.trim() === '0'); }
      resultZeroBtn.addEventListener('click', function () { entryResultInput.value = entryResultInput.value.trim() === '0' ? '' : '0'; syncResultZeroButton(); });
      entryResultInput.addEventListener('input', syncResultZeroButton);

      function renderGameSuggestions() {
        var q = (entryNoteInput.value || '').trim().toLowerCase();
        var list = getAllGames().filter(function (g) { return !q || g.toLowerCase().indexOf(q) !== -1; }).slice(0, 6);
        if (!list.length) { gameSuggestionsBox.classList.add('hidden'); return; }
        gameSuggestionsBox.innerHTML = list.map(function (g) { return '<button type="button" data-game="' + escapeHtml(g) + '" class="game-sug block w-full px-3.5 py-2 text-left text-xs text-zinc-200 hover:bg-zinc-800/80">' + escapeHtml(g) + '</button>'; }).join('');
        gameSuggestionsBox.classList.remove('hidden');
      }
      entryNoteInput.addEventListener('focus', renderGameSuggestions);
      entryNoteInput.addEventListener('input', renderGameSuggestions);
      gameSuggestionsBox.addEventListener('click', function (e) { var btn = e.target.closest('.game-sug'); if (btn) { entryNoteInput.value = btn.getAttribute('data-game'); gameSuggestionsBox.classList.add('hidden'); } });
      document.addEventListener('click', function (e) { if (!e.target.closest('#noteAutocompleteWrap')) gameSuggestionsBox.classList.add('hidden'); });

      entryForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (!state.currentUser || !selectedPlayer || !selectedLocation) return;
        var amount = parseFloat(entryAmountInput.value);
        if (isNaN(amount) || amount <= 0) { showToast('Bitte einen Betrag eingeben'); return; }
        var rawRes = entryResultInput.value.trim();
        var result = rawRes === '' ? null : parseFloat(rawRes);
        var rawNote = (entryNoteInput.value || '').trim();
        var oddsInp = document.getElementById('entryOdds');
        var oddsVal = parseFloat(oddsInp && oddsInp.value);
        var isSports = isSportsbookLocation(selectedLocation);
        var hasOdds = isSports && !isNaN(oddsVal) && oddsVal >= 1.01;

        var oddsPill = oddsInp ? oddsInp.closest('.rounded-full') : null;
        if (isSports && !hasOdds) {
          showToast('Bitte Quote angeben (mind. 1.01)', true);
          if (oddsPill) {
            oddsPill.classList.add('border-rose-500', 'ring-1', 'ring-rose-500/50');
          }
          return;
        }
        if (oddsPill) {
          oddsPill.classList.remove('border-rose-500', 'ring-1', 'ring-rose-500/50');
        }

        var oddsSuffix = hasOdds ? ' @ ' + oddsVal.toFixed(2) : '';
        var note = isSportsbookLocation(selectedLocation)
          ? (rawNote ? selectedBetType + ' · ' + rawNote + oddsSuffix : selectedBetType + oddsSuffix)
          : rawNote;
        var submitBtn = document.getElementById('submitEntryBtn');
        submitBtn.disabled = true;
        try {
          if (note && state.games.indexOf(note) === -1) { await sb.from('games').insert({ user_id: state.currentUser.id, name: note }); state.games.unshift(note); }
          var res = await sb.from('entries').insert({
            user_id: state.currentUser.id, player_name: selectedPlayer, type: 'deposit',
            amount: roundCents(amount), location_name: selectedLocation, note: note,
            result: result !== null ? roundCents(result) : null, timestamp: new Date().toISOString()
          }).select().single();
          if (res.error) throw res.error;
          state.entries.unshift({
            id: res.data.id, userId: res.data.user_id, player: res.data.player_name, type: res.data.type,
            amount: Number(res.data.amount), location: res.data.location_name, note: res.data.note || '',
            result: res.data.result !== null ? Number(res.data.result) : null, splitGroupId: res.data.split_group_id || null, timestamp: res.data.timestamp
          });
          entryAmountInput.value = ''; entryNoteInput.value = ''; entryResultInput.value = ''; if (oddsInp) oddsInp.value = ''; selectedAmount = null;
          sportsResultMode = '';
          syncPresetButtons(); syncResultZeroButton(); syncSportsResultButtons(); showToast('Gespeichert');
        } catch (err) { showToast('Fehler beim Speichern'); } finally { submitBtn.disabled = false; }
      });

      function syncLocationFilters() {
        var opts = '<option value="all">Alle Anbieter</option>' + state.locations.map(function (l) { return '<option value="' + escapeHtml(l) + '">' + escapeHtml(l) + '</option>'; }).join('');
        var fLoc = document.getElementById('feedLocationFilter'), sLoc = document.getElementById('statsLocationFilter');
        var prevF = fLoc.value, prevS = sLoc.value;
        fLoc.innerHTML = opts; sLoc.innerHTML = opts;
        if (state.locations.indexOf(prevF) !== -1) fLoc.value = prevF;
        if (state.locations.indexOf(prevS) !== -1) sLoc.value = prevS;
      }
      function syncPlayerFilter() {
        var allGames = getAllGames().sort(function (a, b) { return a.localeCompare(b, 'de'); });
        var gameOpts = '<option value="all">Alle Spiele</option>' + allGames.map(function (g) {
          return '<option value="' + escapeHtml(g) + '">' + escapeHtml(g) + '</option>';
        }).join('');
        var fGame = document.getElementById('feedGameFilter');
        var sGame = document.getElementById('statsGameFilter');
        if (fGame) {
          var prevF = fGame.value;
          fGame.innerHTML = gameOpts;
          if (allGames.indexOf(prevF) !== -1) fGame.value = prevF;
        }
        if (sGame) {
          var prevS = sGame.value;
          sGame.innerHTML = gameOpts;
          if (allGames.indexOf(prevS) !== -1) sGame.value = prevS;
        }
      }

      function syncFeedDependentFilters() {
        var fTime = document.getElementById('feedTimeFilter');
        var fLoc = document.getElementById('feedLocationFilter');
        var fGame = document.getElementById('feedGameFilter');
        if (!fTime || !fLoc || !fGame) return;

        var tFilter = fTime.value || 'all';
        var prevLoc = fLoc.value || 'all';
        var prevGame = fGame.value || 'all';
        var now = new Date();

        // 1. Einträge im gewählten Zeitraum
        var byTime = state.entries.filter(function (item) {
          return isPrivateOrCompletedTripEntry(item) && matchesTimeFilter(item, tFilter, now);
        });

        // 2. Anbieter-Dropdown aus diesen Einträgen befüllen
        var locSet = {};
        byTime.forEach(function (item) {
          if (item.location) locSet[item.location] = true;
        });
        var availLocs = Object.keys(locSet).sort(function (a, b) { return a.localeCompare(b, 'de'); });
        fLoc.innerHTML = '<option value="all">Alle Anbieter</option>' + availLocs.map(function (l) {
          return '<option value="' + escapeHtml(l) + '">' + escapeHtml(l) + '</option>';
        }).join('');
        fLoc.value = availLocs.indexOf(prevLoc) !== -1 ? prevLoc : 'all';

        // 3. Spiele-Dropdown anhand von Zeitraum + gewähltem Anbieter befüllen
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

      document.getElementById('feedTimeFilter').addEventListener('change', function () {
        syncFeedDependentFilters();
        renderFeed();
      });
      document.getElementById('feedLocationFilter').addEventListener('change', function () {
        syncFeedDependentFilters();
        renderFeed();
      });
      document.getElementById('feedGameFilter').addEventListener('change', renderFeed);
      document.getElementById('resetFeedFiltersBtn').addEventListener('click', function () {
        var fTime = document.getElementById('feedTimeFilter');
        var fLoc = document.getElementById('feedLocationFilter');
        var fGame = document.getElementById('feedGameFilter');
        if (fTime) fTime.value = 'all';
        if (fLoc) fLoc.value = 'all';
        if (fGame) fGame.value = 'all';
        syncFeedDependentFilters();
        renderFeed();
        showToast('Filter zurückgesetzt');
      });
      function renderFeed() {
        syncFeedDependentFilters();
        var tFilter = (document.getElementById('feedTimeFilter') && document.getElementById('feedTimeFilter').value) || 'all';
        var lFilter = (document.getElementById('feedLocationFilter') && document.getElementById('feedLocationFilter').value) || 'all';
        var gFilter = (document.getElementById('feedGameFilter') && document.getElementById('feedGameFilter').value) || 'all';
        var now = new Date();
        var list = state.entries.filter(function (item) {
          if (!isPrivateOrCompletedTripEntry(item)) return false;
          if (lFilter !== 'all' && item.location !== lFilter) return false;
          if (gFilter !== 'all') {
            var itemNote = String(item.note || '').replace(/\s*\(Split\)$/i, '').trim();
            if (itemNote !== gFilter) return false;
          }
          if (tFilter === 'today') {
            if (new Date(item.timestamp).toDateString() !== now.toDateString()) return false;
          } else if (tFilter === 'month') {
            var d2 = new Date(item.timestamp);
            if (d2.getMonth() !== now.getMonth() || d2.getFullYear() !== now.getFullYear()) return false;
          }
          return true;
        });

        var container = document.getElementById('feedList');
        if (!list.length) {
          container.innerHTML = '<div class="rounded-2xl border border-zinc-800 bg-[#111115]/95 p-6 text-center text-xs text-zinc-500">Noch keine Einträge vorhanden.</div>';
          return;
        }
        var groups = [], groupMap = {};
        list.forEach(function (item) {
          if (item.splitGroupId) {
            if (!groupMap[item.splitGroupId]) {
              groupMap[item.splitGroupId] = { isSplit: true, id: item.splitGroupId, items: [] };
              groups.push(groupMap[item.splitGroupId]);
            }
            groupMap[item.splitGroupId].items.push(item);
          } else {
            groups.push({ isSplit: false, item: item });
          }
        });

        container.innerHTML = groups.map(function (grp, idx) {
          var delay = Math.min(idx * 40, 400);
          if (!grp.isSplit) {
            var item = grp.item, resHtml = '';
            if (item.result !== null && item.result !== undefined) {
              var diff = Number(item.result) - Number(item.amount);
              resHtml = '<span class="text-xs font-semibold tabular-nums text-amber-400">Auszahlung: ' + formatEur(item.result) + '</span>' +
                '<span class="text-xs font-semibold tabular-nums ' + (diff >= 0 ? 'text-emerald-300' : 'text-rose-300') + '">(' + formatSignedEur(diff) + ')</span>';
            }
            var isSportsEntry =
              isSportsbookLocation(item.location) ||
              /\b(Einzelwette|Kombiwette|Cashout)\b/i.test(String(item.note || '').trim()) ||
              /@\s*\d+(?:[.,]\d+)?/.test(String(item.note || ''));
            var settleBtn = '';
            if (isSportsEntry) {
              var hasResult = item.result !== null && item.result !== undefined;
              var maxWinFeed = getEntryPotentialWin(item);
              var validCashoutAmount = hasResult &&
                Number(item.result) > 0 &&
                (maxWinFeed === null || Number(item.result) < maxWinFeed);
              var isCashoutBet = validCashoutAmount && /\bCashout\b/i.test(String(item.note || ''));
              var settleLabel = 'Wette auswerten';
              var settleCls = 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20';

              if (hasResult) {
                if (isCashoutBet) {
                  settleLabel = 'Cashout';
                  settleCls = 'border-zinc-600/60 bg-zinc-800/80 text-zinc-300 hover:bg-zinc-700/80';
                } else if (Number(item.result) > Number(item.amount)) {
                  settleLabel = 'Wette gewonnen';
                  settleCls = 'border-amber-400/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25';
                } else {
                  settleLabel = 'Wette verloren';
                  settleCls = 'border-rose-500/45 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25';
                }
              }

              settleBtn = '<button type="button" data-settle="' + escapeHtml(item.id) + '" class="settle-bet shrink-0 rounded-lg border ' + settleCls + ' px-2.5 py-1.5 text-[11px] font-medium">' +
                escapeHtml(settleLabel) +
              '</button>';
            }
            return '<div style="animation-delay:' + delay + 'ms" class="feed-item-anim flex items-center justify-between gap-3 rounded-2xl border border-zinc-800 bg-[#111115]/95 p-3.5 backdrop-blur-sm">' +
              '<div class="min-w-0">' +
                '<div class="flex flex-wrap items-center gap-2">' +
                  '<span class="text-sm font-semibold text-zinc-100">' + escapeHtml(item.player) + '</span>' +
                  '<span class="rounded-md border border-zinc-800 bg-[#0a0a0c] px-2 py-0.5 text-[10px] text-zinc-400">' + escapeHtml(item.location) + '</span>' +
                  '<span class="text-[11px] text-zinc-500">' + formatDateTime(item.timestamp) + '</span>' +
                '</div>' +
                '<div class="mt-1 flex flex-wrap items-center gap-3">' +
                  '<span class="text-xs font-semibold tabular-nums text-sky-400">-' + formatEur(item.amount) + '</span>' +
                  resHtml +
                  (item.note ? '<span class="text-xs text-zinc-400">' + escapeHtml(item.note) + '</span>' : '') +
                '</div>' +
              '</div>' +
              '<div class="flex shrink-0 items-center gap-1.5">' +
                settleBtn +
                '<button type="button" data-del="' + escapeHtml(item.id) + '" class="del-entry shrink-0 rounded-lg border border-zinc-800 bg-[#0a0a0c] px-2.5 py-1.5 text-[11px] text-zinc-400 hover:border-rose-500/50 hover:text-rose-300">Löschen</button>' +
              '</div>' +
            '</div>';
          }

          var first = grp.items[0];
          var totalAmt = grp.items.reduce(function (a, x) { return a + (Number(x.amount) || 0); }, 0);
          var hasRes = grp.items.some(function (x) { return x.result !== null && x.result !== undefined; });
          var totalRes = grp.items.reduce(function (a, x) { return a + (Number(x.result) || 0); }, 0);
          var totalDiff = totalRes - totalAmt;
          var cleanNote = String(first.note || '').replace(/\s*\(Split\)$/i, '').trim();
          var names = grp.items.map(function (x) { return escapeHtml(x.player); }).join(' · ');

          var membersHtml = grp.items.map(function (x) {
            var mRes = '';
            if (x.result !== null && x.result !== undefined) {
              var mDiff = Number(x.result) - Number(x.amount);
              var mCls = mDiff >= 0 ? 'text-emerald-300' : 'text-rose-300';
              mRes = '<span class="text-amber-400">' + formatEur(x.result) + '</span> <span class="' + mCls + '">(' + formatSignedEur(mDiff) + ')</span>';
            }
            return '<div class="flex items-center justify-between text-[11px] text-zinc-400">' +
              '<span class="font-medium text-zinc-300">' + escapeHtml(x.player) + '</span>' +
              '<div class="flex items-center gap-3 tabular-nums">' +
                '<span class="text-sky-400">-' + formatEur(x.amount) + '</span>' +
                mRes +
              '</div>' +
            '</div>';
          }).join('');

          var isSplitSports =
            isSportsbookLocation(first.location) ||
            /\b(Einzelwette|Kombiwette|Cashout)\b/i.test(cleanNote) ||
            /@\s*\d+(?:[.,]\d+)?/.test(cleanNote);
          var splitSettleBtn = '';
          if (isSplitSports) {
            var splitHasResult = grp.items.some(function (x) { return x.result !== null && x.result !== undefined; });
            var splitMaxWin = getEntryPotentialWin({ amount: totalAmt, note: cleanNote });
            var splitValidCashout = splitHasResult &&
              totalRes > 0 &&
              (splitMaxWin === null || totalRes < splitMaxWin);
            var splitIsCashout = splitValidCashout && /\bCashout\b/i.test(String(first.note || ''));
            var splitLabel = 'Wette auswerten';
            var splitCls = 'border-emerald-500/40 bg-emerald-500/10 text-emerald-300 hover:bg-emerald-500/20';

            if (splitHasResult) {
              if (splitIsCashout) {
                splitLabel = 'Cashout';
                splitCls = 'border-zinc-600/60 bg-zinc-800/80 text-zinc-300 hover:bg-zinc-700/80';
              } else if (totalRes > totalAmt) {
                splitLabel = 'Wette gewonnen';
                splitCls = 'border-amber-400/50 bg-amber-500/15 text-amber-300 hover:bg-amber-500/25';
              } else {
                splitLabel = 'Wette verloren';
                splitCls = 'border-rose-500/45 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25';
              }
            }

            splitSettleBtn = '<button type="button" data-settle-group="' + escapeHtml(grp.id) + '" class="settle-split-bet shrink-0 rounded-lg border ' + splitCls + ' px-2.5 py-1.5 text-[11px] font-medium">' +
              escapeHtml(splitLabel) +
            '</button>';
          }

          return '<div style="animation-delay:' + delay + 'ms" class="feed-item-anim space-y-2.5 rounded-2xl border border-zinc-800 bg-[#111115]/95 p-3.5 backdrop-blur-sm">' +
            '<div class="flex items-start justify-between gap-3">' +
              '<div class="min-w-0">' +
                '<div class="flex flex-wrap items-center gap-2">' +
                  '<span class="rounded-md border border-zinc-800 bg-[#0a0a0c] px-2 py-0.5 text-[10px] text-zinc-400">Split</span>' +
                  '<span class="text-sm font-semibold text-zinc-100">' + names + '</span>' +
                  '<span class="rounded-md border border-zinc-800 bg-[#0a0a0c] px-2 py-0.5 text-[10px] text-zinc-400">' + escapeHtml(first.location) + '</span>' +
                  '<span class="text-[11px] text-zinc-500">' + formatDateTime(first.timestamp) + '</span>' +
                '</div>' +
                '<div class="mt-1 flex flex-wrap items-center gap-3">' +
                  '<span class="text-xs font-semibold tabular-nums text-sky-400">Gesamt: -' + formatEur(totalAmt) + '</span>' +
                  (hasRes ? '<span class="text-xs font-semibold tabular-nums text-amber-400">Auszahlung: ' + formatEur(totalRes) + '</span><span class="text-xs font-semibold tabular-nums ' + (totalDiff >= 0 ? 'text-emerald-300' : 'text-rose-300') + '">(' + formatSignedEur(totalDiff) + ')</span>' : '') +
                  (cleanNote && cleanNote.toLowerCase() !== 'split' ? '<span class="text-xs text-zinc-400">' + escapeHtml(cleanNote) + '</span>' : '') +
                '</div>' +
              '</div>' +
              '<div class="flex shrink-0 items-center gap-1.5">' +
                splitSettleBtn +
                '<button type="button" data-del-group="' + escapeHtml(grp.id) + '" class="del-group shrink-0 rounded-lg border border-zinc-800 bg-[#0a0a0c] px-2.5 py-1.5 text-[11px] text-zinc-400 hover:border-rose-500/50 hover:text-rose-300">Löschen</button>' +
              '</div>' +
            '</div>' +
            '<div class="space-y-1 border-t border-zinc-800/80 pt-2">' + membersHtml + '</div>' +
          '</div>';
        }).join('');
      }

      function getEntryPotentialWin(item) {
        if (!item) return null;
        var oddsMatch = String(item.note || '').match(/@[\s\r\n]*(\d+(?:[.,]\d+)?)/);
        var parsedOdds = oddsMatch ? parseFloat(oddsMatch[1].replace(',', '.')) : NaN;
        var stake = Number(item.amount) || 0;
        if (isNaN(parsedOdds) || parsedOdds < 1.01 || stake <= 0) return null;
        return roundCents(stake * parsedOdds);
      }

      var settleBetId = null;
      var settleSplitGroupId = null;
      var settleBetModal = document.getElementById('settleBetModal');
      var settleBetForm = document.getElementById('settleBetForm');
      var settleBetAmount = document.getElementById('settleBetAmount');
      var settleBetMeta = document.getElementById('settleBetMeta');

      function closeSettleBetModal() {
        if (!settleBetModal) return;
        settleBetModal.classList.add('hidden');
        settleBetModal.classList.remove('flex');
        settleBetId = null;
        settleSplitGroupId = null;
      }

      if (document.getElementById('cancelSettleBetBtn')) {
        document.getElementById('cancelSettleBetBtn').addEventListener('click', closeSettleBetModal);
      }
      if (settleBetModal) {
        settleBetModal.addEventListener('click', function (e) {
          if (e.target === settleBetModal) closeSettleBetModal();
        });
      }
      if (document.getElementById('settleBetZeroBtn')) {
        document.getElementById('settleBetZeroBtn').addEventListener('click', function () {
          if (settleBetAmount) settleBetAmount.value = '0.00';
        });
      }
      if (settleBetForm) {
        settleBetForm.addEventListener('submit', async function (e) {
          e.preventDefault();
          if (!state.currentUser || (!settleBetId && !settleSplitGroupId)) return;
          var isSplitMode = Boolean(settleSplitGroupId);
          var grpItems = isSplitMode
            ? state.entries.filter(function (x) { return x.splitGroupId === settleSplitGroupId; })
            : [];
          var target = isSplitMode
            ? grpItems[0]
            : state.entries.find(function (x) { return x.id === settleBetId; });
          if (!target) return;
          var rawVal = settleBetAmount ? String(settleBetAmount.value || '').trim().replace(',', '.') : '';
          var val = rawVal !== '' ? parseFloat(rawVal) : NaN;

          if (rawVal === '' && settleBetAmount) {
            var phRaw = String(settleBetAmount.placeholder || '').trim().replace(',', '.');
            var phVal = parseFloat(phRaw);
            if (!isNaN(phVal) && phVal > 0) {
              val = phVal;
            }
          }

          if (isNaN(val) || val < 0) {
            showToast('Bitte gültigen Betrag eingeben', true);
            return;
          }
          var checkItem = isSplitMode
            ? {
                amount: grpItems.reduce(function (a, x) { return a + (Number(x.amount) || 0); }, 0),
                note: String(target.note || '').replace(/\s*\(Split\)$/i, '').trim()
              }
            : target;
          var maxWin = getEntryPotentialWin(checkItem);

          if (maxWin !== null && roundCents(val) > maxWin) {
            showToast('Betrag darf den Gewinn-Betrag (' + formatEur(maxWin) + ') nicht überschreiten', true);
            return;
          }

          var rounded = roundCents(val);
          var cashoutCb = document.getElementById('settleBetCashout');
          var markCashout = Boolean(cashoutCb && cashoutCb.checked);

          if (markCashout) {
            if (rounded <= 0) {
              showToast('Cashout nur möglich, wenn der Betrag größer als 0,00 € ist', true);
              return;
            }
            if (maxWin !== null && rounded >= maxWin) {
              showToast('Cashout nur möglich, wenn der Betrag unter ' + formatEur(maxWin) + ' liegt', true);
              return;
            }
          }

          var baseNote = String(target.note || '').replace(/\s*·\s*Cashout\b/gi, '').trim();
          var nextNote = markCashout ? (baseNote ? baseNote + ' · Cashout' : 'Cashout') : baseNote;

          if (isSplitMode) {
            var totalStake = grpItems.reduce(function (a, x) { return a + (Number(x.amount) || 0); }, 0) || 1;
            var allocRes = 0;
            var splitBaseNote = String(target.note || '')
              .replace(/\s*·\s*Cashout\b/gi, '')
              .replace(/\s*\(Split\)$/i, '')
              .trim();
            var splitNextNote = markCashout
              ? (splitBaseNote ? splitBaseNote + ' · Cashout (Split)' : 'Cashout (Split)')
              : (splitBaseNote ? splitBaseNote + ' (Split)' : 'Split');

            for (var i = 0; i < grpItems.length; i++) {
              var entryRow = grpItems[i];
              var isLast = i === grpItems.length - 1;
              var partRes = isLast
                ? roundCents(rounded - allocRes)
                : roundCents(rounded * ((Number(entryRow.amount) || 0) / totalStake));
              allocRes = roundCents(allocRes + partRes);

              var gUpd = await sb.from('entries')
                .update({ result: partRes, note: splitNextNote })
                .eq('id', entryRow.id)
                .eq('user_id', state.currentUser.id);
              if (gUpd.error) {
                showToast('Fehler beim Auswerten', true);
                return;
              }
              entryRow.result = partRes;
              entryRow.note = splitNextNote;
            }
          } else {
            var upd = await sb.from('entries')
              .update({ result: rounded, note: nextNote })
              .eq('id', target.id)
              .eq('user_id', state.currentUser.id);
            if (upd.error) {
              showToast('Fehler beim Auswerten', true);
              return;
            }
            target.result = rounded;
            target.note = nextNote;
          }

          closeSettleBetModal();
          renderFeed();
          renderOverview();
          showToast('Wette ausgewertet · ' + formatEur(rounded));
        });
      }

      if (settleBetAmount) {
        settleBetAmount.addEventListener('input', function () {
          var checkItem = null;
          if (settleSplitGroupId) {
            var grpRows = state.entries.filter(function (x) { return x.splitGroupId === settleSplitGroupId; });
            if (!grpRows.length) return;
            checkItem = {
              amount: grpRows.reduce(function (a, x) { return a + (Number(x.amount) || 0); }, 0),
              note: String(grpRows[0].note || '').replace(/\s*\(Split\)$/i, '').trim()
            };
          } else if (settleBetId) {
            checkItem = state.entries.find(function (x) { return x.id === settleBetId; }) || null;
          }
          var maxWin = getEntryPotentialWin(checkItem);
          if (maxWin === null) return;
          var raw = String(settleBetAmount.value || '').trim().replace(',', '.');
          var num = parseFloat(raw);
          if (!isNaN(num) && num > maxWin) {
            settleBetAmount.value = maxWin.toFixed(2);
          }
        });
      }

      document.getElementById('feedList').addEventListener('click', function (e) {
        var settleBtn = e.target.closest('.settle-bet');
        if (settleBtn) {
          var sid = settleBtn.getAttribute('data-settle');
          var target = state.entries.find(function (x) { return x.id === sid; });
          if (!target || !settleBetModal) return;
          settleBetId = sid;
          if (settleBetMeta) {
            settleBetMeta.textContent = target.location + (target.note ? ' · ' + target.note : '') + ' · Einsatz: ' + formatEur(target.amount);
          }
          if (settleBetAmount) {
            var noteStr = String(target.note || '');
            var oddsMatch = noteStr.match(/@[\s\r\n]*(\d+(?:[.,]\d+)?)/);
            var parsedOdds = oddsMatch ? parseFloat(oddsMatch[1].replace(',', '.')) : NaN;
            var stake = Number(target.amount) || 0;
            var potentialWin = (!isNaN(parsedOdds) && parsedOdds >= 1.01 && stake > 0)
              ? roundCents(stake * parsedOdds)
              : null;

            settleBetAmount.placeholder = potentialWin !== null
              ? potentialWin.toFixed(2)
              : '0.00';
            settleBetAmount.value = (target.result !== null && target.result !== undefined)
              ? Number(target.result).toFixed(2)
              : '';
          }
          var cashoutCb = document.getElementById('settleBetCashout');
          if (cashoutCb) {
            cashoutCb.checked = /\bCashout\b/i.test(String(target.note || ''));
          }
          settleBetModal.classList.remove('hidden');
          settleBetModal.classList.add('flex');
          setTimeout(function () { if (settleBetAmount) settleBetAmount.focus(); }, 40);
          return;
        }
        var splitSettleBtn = e.target.closest('.settle-split-bet');
        if (splitSettleBtn) {
          var gid = splitSettleBtn.getAttribute('data-settle-group');
          var grpItems = state.entries.filter(function (x) { return x.splitGroupId === gid; });
          if (!grpItems.length || !settleBetModal) return;

          settleBetId = null;
          settleSplitGroupId = gid;

          var firstItem = grpItems[0];
          var totalStake = grpItems.reduce(function (a, x) { return a + (Number(x.amount) || 0); }, 0);
          var hasAnyRes = grpItems.some(function (x) { return x.result !== null && x.result !== undefined; });
          var totalResult = grpItems.reduce(function (a, x) { return a + (Number(x.result) || 0); }, 0);
          var cleanNote = String(firstItem.note || '').replace(/\s*\(Split\)$/i, '').trim();

          if (settleBetMeta) {
            settleBetMeta.textContent = 'Split · ' + firstItem.location + (cleanNote ? ' · ' + cleanNote : '') + ' · Einsatz: ' + formatEur(totalStake);
          }
          if (settleBetAmount) {
            var potWin = getEntryPotentialWin({ amount: totalStake, note: cleanNote });
            settleBetAmount.placeholder = potWin !== null ? potWin.toFixed(2) : '0.00';
            settleBetAmount.value = hasAnyRes ? totalResult.toFixed(2) : '';
          }
          var cashoutCb = document.getElementById('settleBetCashout');
          if (cashoutCb) {
            cashoutCb.checked = /\bCashout\b/i.test(String(firstItem.note || ''));
          }

          settleBetModal.classList.remove('hidden');
          settleBetModal.classList.add('flex');
          setTimeout(function () { if (settleBetAmount) settleBetAmount.focus(); }, 40);
          return;
        }
        var grpBtn = e.target.closest('.del-group');
        if (grpBtn) {
          var gid = grpBtn.getAttribute('data-del-group');
          openConfirm('Split-Gruppe löschen?', 'Alle Einträge dieser Split-Session werden entfernt.', async function () {
            await sb.from('entries').delete().eq('split_group_id', gid).eq('user_id', state.currentUser.id);
            state.entries = state.entries.filter(function (x) { return x.splitGroupId !== gid; });
            renderFeed(); renderOverview(); showToast('Gelöscht');
          });
          return;
        }
        var btn = e.target.closest('.del-entry');
        if (!btn) return;
        var id = btn.getAttribute('data-del');
        openConfirm('Eintrag löschen?', 'Dieser Eintrag wird dauerhaft entfernt.', async function () {
          await sb.from('entries').delete().eq('id', id).eq('user_id', state.currentUser.id);
          state.entries = state.entries.filter(function (x) { return x.id !== id; });
          renderFeed(); renderOverview(); showToast('Gelöscht');
        });
      });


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
          state.players.push(name); if (!selectedPlayer) selectedPlayer = name;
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
          state.locations.push(loc); if (!selectedLocation) selectedLocation = loc;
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

      // Split mode
      var modeSingleBtn = document.getElementById('modeSingleBtn'), modeSplitBtn = document.getElementById('modeSplitBtn'), splitForm = document.getElementById('splitForm');
      var splitSelectedPlayers = [], splitShares = {}, splitSelectedLocation = '', splitMoreLocationsOpen = false;
      function setEntryMode(mode) {
        var isSplit = mode === 'split';
        entryForm.classList.toggle('hidden', isSplit); splitForm.classList.toggle('hidden', !isSplit); splitForm.classList.toggle('flex', isSplit);
        modeSingleBtn.classList.toggle('active-emerald', !isSplit); modeSplitBtn.classList.toggle('active-emerald', isSplit);
        if (isSplit) { if (!splitSelectedLocation || state.locations.indexOf(splitSelectedLocation) === -1) splitSelectedLocation = state.primaryLocations[0] || state.locations[0] || ''; renderSplitUI(); }
      }
      modeSingleBtn.addEventListener('click', function () { setEntryMode('single'); });
      modeSplitBtn.addEventListener('click', function () { setEntryMode('split'); });
      function resetSplitEqual() { splitShares = {}; if (!splitSelectedPlayers.length) return; var eq = 100 / splitSelectedPlayers.length; splitSelectedPlayers.forEach(function (p) { splitShares[p] = eq; }); }
      function renderSplitUI() {
        syncSplitNoteFieldLabel(splitSelectedLocation);
        var count = Math.max(2, splitSelectedPlayers.length), base = count * 25;
        document.getElementById('splitTotalAmount').placeholder = base;
        document.querySelectorAll('.split-quick-amt').forEach(function (btn, idx) { var v = base * (idx + 1); btn.setAttribute('data-split-preset', String(v)); btn.textContent = v + ' €'; });
        document.getElementById('splitPlayerCountBadge').textContent = splitSelectedPlayers.length + ' gewählt';
        document.getElementById('splitPlayerChips').innerHTML = state.players.map(function (p) { return '<button type="button" data-split-player="' + escapeHtml(p) + '" class="split-p-chip rounded-full border px-3.5 py-2 text-xs font-semibold ' + (splitSelectedPlayers.indexOf(p) !== -1 ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-300') + '">' + escapeHtml(p) + '</button>'; }).join('');
        var prims = state.primaryLocations.filter(function (l) { return state.locations.indexOf(l) !== -1; }).slice(0, MAX_PRIMARY_LOCATIONS);
        var extras = state.locations.filter(function (l) { return prims.indexOf(l) === -1; });
        document.getElementById('splitPrimaryLocationChips').innerHTML = prims.map(function (l) { return '<button type="button" data-split-loc="' + escapeHtml(l) + '" class="split-loc-chip rounded-full border px-4 py-2 text-xs font-semibold ' + (l === splitSelectedLocation ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-300') + '">' + escapeHtml(l) + '</button>'; }).join('');
        document.getElementById('splitSecondaryLocationChips').innerHTML = extras.map(function (l) { return '<button type="button" data-split-loc="' + escapeHtml(l) + '" class="split-loc-chip rounded-full border px-3.5 py-1.5 text-xs font-medium ' + (l === splitSelectedLocation ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-300') + '">' + escapeHtml(l) + '</button>'; }).join('');
        document.getElementById('splitToggleMoreLocationsBtn').classList.toggle('hidden', extras.length === 0 || prims.length === 0);
        document.getElementById('splitSecondaryLocationsBox').classList.toggle('hidden', !(extras.length > 0 && (prims.length === 0 || splitMoreLocationsOpen)));
        renderSplitSliders();
      }
      function renderSplitSliders() {
        var total = parseFloat(document.getElementById('splitTotalAmount').value) || 0, box = document.getElementById('splitSlidersContainer');
        if (splitSelectedPlayers.length < 2) { box.innerHTML = '<div class="text-center text-xs text-zinc-500">Bitte oben mindestens 2 Spieler auswählen.</div>'; return; }
        if (splitSelectedPlayers.length === 2) {
          var p1 = splitSelectedPlayers[0], p2 = splitSelectedPlayers[1], pct1 = Math.round(splitShares[p1] !== undefined ? splitShares[p1] : 50), pct2 = 100 - pct1;
          var amt1 = roundCents((total * pct1) / 100), amt2 = roundCents(total - amt1);
          box.innerHTML = '<div class="flex items-center justify-between text-xs font-semibold"><span class="text-emerald-300">' + escapeHtml(p1) + ': ' + formatEur(amt1) + ' (' + pct1 + '%)</span><span class="text-zinc-200">' + escapeHtml(p2) + ': ' + formatEur(amt2) + ' (' + pct2 + '%)</span></div><input type="range" id="splitTwoSlider" min="0" max="100" step="1" value="' + pct1 + '" class="w-full accent-emerald-500 cursor-pointer" />';
          document.getElementById('splitTwoSlider').addEventListener('input', function (e) { var v = Number(e.target.value); splitShares[p1] = v; splitShares[p2] = 100 - v; renderSplitSliders(); });
          return;
        }
        var sum = splitSelectedPlayers.reduce(function (a, p) { return a + (splitShares[p] || 0); }, 0) || 1, alloc = 0;
        box.innerHTML = splitSelectedPlayers.map(function (p, i) {
          var norm = ((splitShares[p] || 0) / sum) * 100, amt = i === splitSelectedPlayers.length - 1 ? roundCents(total - alloc) : roundCents((total * norm) / 100);
          alloc = roundCents(alloc + amt);
          return '<div class="space-y-1"><div class="flex justify-between text-xs"><span class="font-medium text-zinc-200">' + escapeHtml(p) + '</span><span class="tabular-nums text-emerald-300">' + formatEur(amt) + ' (' + norm.toFixed(0) + '%)</span></div><input type="range" data-sp-slider="' + escapeHtml(p) + '" min="0" max="100" step="1" value="' + Math.round(splitShares[p] || 0) + '" class="split-multi-slider w-full accent-emerald-500 cursor-pointer" /></div>';
        }).join('');
        box.querySelectorAll('.split-multi-slider').forEach(function (inp) { inp.addEventListener('input', function (e) { splitShares[e.target.getAttribute('data-sp-slider')] = Number(e.target.value); renderSplitSliders(); }); });
      }
      document.getElementById('splitPlayerChips').addEventListener('click', function (e) { var btn = e.target.closest('.split-p-chip'); if (!btn) return; var p = btn.getAttribute('data-split-player'), idx = splitSelectedPlayers.indexOf(p); if (idx === -1) splitSelectedPlayers.push(p); else splitSelectedPlayers.splice(idx, 1); resetSplitEqual(); renderSplitUI(); });
      function onSplitLoc(e) { var btn = e.target.closest('.split-loc-chip'); if (btn) { splitSelectedLocation = btn.getAttribute('data-split-loc'); renderSplitUI(); } }
      document.getElementById('splitPrimaryLocationChips').addEventListener('click', onSplitLoc);
      document.getElementById('splitSecondaryLocationChips').addEventListener('click', onSplitLoc);
      document.getElementById('splitToggleMoreLocationsBtn').addEventListener('click', function () { splitMoreLocationsOpen = !splitMoreLocationsOpen; renderSplitUI(); });
      document.querySelectorAll('.split-quick-amt').forEach(function (btn) { btn.addEventListener('click', function () { document.getElementById('splitTotalAmount').value = btn.getAttribute('data-split-preset'); renderSplitSliders(); }); });
      document.getElementById('splitTotalAmount').addEventListener('input', renderSplitSliders);
      document.getElementById('splitResetEqualBtn').addEventListener('click', function () { resetSplitEqual(); renderSplitSliders(); });
      document.getElementById('splitResultZeroBtn').addEventListener('click', function () { var inp = document.getElementById('splitTotalResult'); inp.value = inp.value.trim() === '0' ? '' : '0'; document.getElementById('splitResultZeroBtn').classList.toggle('active-red', inp.value.trim() === '0'); });
      splitForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (!state.currentUser || splitSelectedPlayers.length < 2 || !splitSelectedLocation) { showToast('Bitte Spieler & Anbieter wählen'); return; }
        var totalAmt = parseFloat(document.getElementById('splitTotalAmount').value);
        if (isNaN(totalAmt) || totalAmt <= 0) { showToast('Bitte Gesamtbetrag eingeben'); return; }
        var isSplitSports = isSportsbookLocation(splitSelectedLocation);
        var splitOddsInp = document.getElementById('splitOdds');
        var splitOddsVal = parseFloat(splitOddsInp && splitOddsInp.value);
        var hasSplitOdds = isSplitSports && !isNaN(splitOddsVal) && splitOddsVal >= 1.01;
        var splitOddsPill = splitOddsInp ? splitOddsInp.closest('.rounded-full') : null;

        if (isSplitSports && !hasSplitOdds) {
          showToast('Bitte Quote angeben (mind. 1.01)', true);
          if (splitOddsPill) splitOddsPill.classList.add('border-rose-500', 'ring-1', 'ring-rose-500/50');
          return;
        }
        clearSplitOddsError();

        var rawRes = document.getElementById('splitTotalResult').value.trim(), totalRes = rawRes === '' ? null : parseFloat(rawRes);
        var noteBase = (document.getElementById('splitNote').value || '').trim();
        var oddsSuffix = hasSplitOdds ? ' @ ' + splitOddsVal.toFixed(2) : '';
        var sportsNote = noteBase ? splitSelectedBetType + ' · ' + noteBase + oddsSuffix : splitSelectedBetType + oddsSuffix;
        var note = isSplitSports
          ? sportsNote + ' (Split)'
          : (noteBase ? noteBase + ' (Split)' : 'Split');
        var ts = new Date().toISOString(), sum = splitSelectedPlayers.reduce(function (a, p) { return a + (splitShares[p] || 0); }, 0) || 1;
        var splitGroupId = 'sp_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), allocAmt = 0, allocRes = 0;
        var rows = splitSelectedPlayers.map(function (p, i) {
          var isLast = i === splitSelectedPlayers.length - 1, ratio = (splitShares[p] || 0) / sum;
          var pAmt = isLast ? roundCents(totalAmt - allocAmt) : roundCents(totalAmt * ratio); allocAmt = roundCents(allocAmt + pAmt);
          var pRes = totalRes !== null ? (isLast ? roundCents(totalRes - allocRes) : roundCents(totalRes * ratio)) : null; if (pRes !== null) allocRes = roundCents(allocRes + pRes);
          return { user_id: state.currentUser.id, split_group_id: splitGroupId, player_name: p, type: 'deposit', amount: pAmt, location_name: splitSelectedLocation, note: note, result: pRes, timestamp: ts };
        });
        var res = await sb.from('entries').insert(rows).select();
        if (res.error) { showToast('Fehler beim Speichern'); return; }
        (res.data || []).forEach(function (row) { state.entries.unshift({ id: row.id, userId: row.user_id, splitGroupId: row.split_group_id, player: row.player_name, type: row.type, amount: Number(row.amount), location: row.location_name, note: row.note || '', result: row.result !== null ? Number(row.result) : null, timestamp: row.timestamp }); });
        document.getElementById('splitTotalAmount').value = ''; document.getElementById('splitTotalResult').value = ''; document.getElementById('splitNote').value = '';
        resetSplitEqual(); renderSplitSliders(); showToast('Split gespeichert');
      });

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
