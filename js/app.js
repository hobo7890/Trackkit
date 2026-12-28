    document.addEventListener('DOMContentLoaded', function () {
      'use strict';

      var SUPABASE_URL = 'https://jboyyffvjfnmydhtnnmr.supabase.co';
      var SUPABASE_KEY = 'sb_publishable_RhElKjca_0ZYL-uErHxz0Q_T1AdT4gw';
      var sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

      var LS_PLAYERS = 'sessionlog_players_v1';
      var LS_LOCATIONS = 'sessionlog_locations_v2';
      var LS_PRIMARY = 'sessionlog_primary_locations_v1';
      var LS_GAMES = 'sessionlog_games_v1';
      var LS_ENTRIES = 'sessionlog_entries_v1';

      var TAB_ORDER = ['add', 'feed', 'overview', 'friends', 'friends-manage', 'groups', 'groups-manage', 'group-detail', 'settings', 'preferences'];      var MAX_PRIMARY_LOCATIONS = 3;
      var DEFAULT_GAMES = ['Blackjack', 'Roulette', 'Book of Ra', 'Book of Dead', 'Eye of Horus', 'Gates of Olympus', 'Sweet Bonanza'];

      var currentUser = null;
      var myProfile = null;
      var authMode = 'login';
      var players = [];
      var locations = [];
      var primaryLocations = [];
      var games = DEFAULT_GAMES.slice();
      var entries = [];
      var friendEntries = [];
      var friendships = [];
      var friendProfilesMap = {};

      var activeTab = 'add';
      var selectedPlayer = '';
      var selectedAmount = null;
      var selectedLocation = '';
      var moreLocationsOpen = false;
      var inlineLocOpen = false;
      var pendingConfirmCallback = null;

      function safeReadLS(key, fallback) {
        try {
          var raw = localStorage.getItem(key);
          if (raw === null) return fallback;
          var parsed = JSON.parse(raw);
          return parsed !== null && parsed !== undefined ? parsed : fallback;
        } catch (err) { return fallback; }
      }
      function roundCents(val) { return Math.round(Number(val) * 100) / 100; }
      var LS_CURRENCY = 'trackkit_currency_v1';
      var CURRENCY_SYMBOLS = { EUR: '€', USD: '$', GBP: '£', CHF: 'CHF' };
      var currentCurrency = safeReadLS(LS_CURRENCY, 'EUR');
      if (!CURRENCY_SYMBOLS[currentCurrency]) currentCurrency = 'EUR';

      function getCurrencySymbol() {
        return CURRENCY_SYMBOLS[currentCurrency] || '€';
      }

      function formatEur(val) {
        var sym = getCurrencySymbol();
        var num = (Number(val) || 0).toLocaleString(currentLang === 'en' ? 'en-US' : 'de-DE', {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2
        });
        return currentCurrency === 'USD' || currentCurrency === 'GBP'
          ? sym + num
          : num + ' ' + sym;
      }

      function formatSignedEur(val) {
        var num = Number(val) || 0;
        var sign = num > 0 ? '+' : (num < 0 ? '-' : '');
        return sign + formatEur(Math.abs(num));
      }
      function animateNumber(el, targetVal, signed) {
        if (!el) return;
        var start = performance.now(), duration = 900;
        function tick(now) {
          var p = Math.min((now - start) / duration, 1);
          var eased = 1 - Math.pow(1 - p, 4);
          el.textContent = signed ? formatSignedEur(targetVal * eased) : formatEur(targetVal * eased);
          if (p < 1) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      }
      function formatDateTime(iso) {
        try {
          var d = new Date(iso);
          return d.toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit' }) + ' · ' +
            d.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' });
        } catch (e) { return ''; }
      }
      function escapeHtml(str) {
        return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
      }

      var authScreen = document.getElementById('authScreen');
      var appShell = document.getElementById('appShell');
      var authTabLogin = document.getElementById('authTabLogin');
      var authTabRegister = document.getElementById('authTabRegister');
      var authNameWrap = document.getElementById('authNameWrap');
      var authNameInput = document.getElementById('authName');
      var authEmailInput = document.getElementById('authEmail');
      var authPasswordInput = document.getElementById('authPassword');
      var authError = document.getElementById('authError');
      var authSuccess = document.getElementById('authSuccess');
      var authSubmitBtn = document.getElementById('authSubmitBtn');
      var authForm = document.getElementById('authForm');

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
      var confirmModal = document.getElementById('confirmModal');
      var playerStatsModal = document.getElementById('playerStatsModal');
      var toastEl = document.getElementById('toast');
      var toastTimer = null;

      function showToast(msg, isError) {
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

      // --- AUTH ---
      function setAuthMode(mode) {
        authMode = mode;
        var isReg = mode === 'register';
        authTabLogin.classList.toggle('active-emerald', !isReg);
        authTabRegister.classList.toggle('active-emerald', isReg);
        authNameWrap.classList.toggle('hidden', !isReg);
        authSubmitBtn.textContent = isReg ? 'Konto erstellen' : 'Anmelden';
        authError.classList.add('hidden');
        authSuccess.classList.add('hidden');
      }
      authTabLogin.addEventListener('click', function () { setAuthMode('login'); });
      authTabRegister.addEventListener('click', function () { setAuthMode('register'); });

      authForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        authError.classList.add('hidden');
        authSuccess.classList.add('hidden');
        var email = (authEmailInput.value || '').trim();
        var password = authPasswordInput.value || '';
        var displayName = (authNameInput.value || '').trim();
        if (!email || password.length < 6) {
          authError.textContent = 'Bitte gültige E-Mail und Passwort (mind. 6 Zeichen) eingeben.';
          authError.classList.remove('hidden');
          return;
        }
        authSubmitBtn.disabled = true;
        authSubmitBtn.textContent = 'Bitte warten…';
        try {
          if (authMode === 'register') {
            var res = await sb.auth.signUp({ email: email, password: password, options: { data: { display_name: displayName || email.split('@')[0] } } });
            if (res.error) throw res.error;
            if (res.data.session) {
              await ensureProfile(res.data.user, displayName || email.split('@')[0]);
              await onSignedIn(res.data.user);
            } else {
              authSuccess.textContent = 'Konto erstellt! Bitte bestätige kurz deine E-Mail-Adresse.';
              authSuccess.classList.remove('hidden');
              setAuthMode('login');
            }
          } else {
            var loginRes = await sb.auth.signInWithPassword({ email: email, password: password });
            if (loginRes.error) throw loginRes.error;
            await onSignedIn(loginRes.data.user);
          }
        } catch (err) {
          authError.textContent = err && err.message ? err.message : 'Anmeldung fehlgeschlagen.';
          authError.classList.remove('hidden');
        } finally {
          authSubmitBtn.disabled = false;
          authSubmitBtn.textContent = authMode === 'register' ? 'Konto erstellen' : 'Anmelden';
        }
      });

      async function handleLogout() {
        await sb.auth.signOut();
        currentUser = null;
        myProfile = null;
        appShell.classList.add('hidden');
        authScreen.classList.remove('hidden');
        authPasswordInput.value = '';
        showToast('Abgemeldet');
      }
      document.getElementById('logoutBtnDesktop').addEventListener('click', handleLogout);
      document.getElementById('logoutBtnMobile').addEventListener('click', handleLogout);

      async function ensureProfile(user, fallbackName) {
        var existing = await sb.from('profiles').select('id, display_name, friend_code').eq('id', user.id).maybeSingle();
        if (!existing.data) {
          var name = fallbackName || (user.user_metadata && user.user_metadata.display_name) || user.email.split('@')[0];
          var ins = await sb.from('profiles').insert({ id: user.id, display_name: name }).select('id, display_name, friend_code').single();
          return ins.data || { id: user.id, display_name: name, friend_code: 'TRK-------' };
        }
        if (!existing.data.friend_code) {
          var upd = await sb.from('profiles').update({}).eq('id', user.id).select('id, display_name, friend_code').single();
          return upd.data || existing.data;
        }
        return existing.data;
      }

      // --- LOAD DATA ---
      async function loadAllData() {
        if (!currentUser) return;
        var uid = currentUser.id;

        var [pRes, lRes, gRes, eRes, fRes] = await Promise.all([
          sb.from('players').select('name').eq('user_id', uid).order('created_at', { ascending: true }),
          sb.from('locations').select('name, is_primary').eq('user_id', uid).order('created_at', { ascending: true }),
          sb.from('games').select('name').eq('user_id', uid).order('created_at', { ascending: false }),
          sb.from('entries').select('*').order('timestamp', { ascending: false }),
          sb.from('friendships').select('*').or('requester_id.eq.' + uid + ',addressee_id.eq.' + uid)
        ]);

        players = (pRes.data || []).map(function (x) { return x.name; });
        locations = (lRes.data || []).map(function (x) { return x.name; });
        primaryLocations = (lRes.data || []).filter(function (x) { return x.is_primary; }).map(function (x) { return x.name; }).slice(0, MAX_PRIMARY_LOCATIONS);
        games = (gRes.data && gRes.data.length) ? gRes.data.map(function (x) { return x.name; }) : DEFAULT_GAMES.slice();
        friendships = fRes.data || [];

        var peerIds = [];
        friendships.forEach(function (f) {
          var other = f.requester_id === uid ? f.addressee_id : f.requester_id;
          if (other && peerIds.indexOf(other) === -1) peerIds.push(other);
        });
        friendProfilesMap = {};
        if (peerIds.length) {
          var profRes = await sb.from('profiles').select('id, display_name, friend_code').in('id', peerIds);
          (profRes.data || []).forEach(function (p) { friendProfilesMap[p.id] = p; });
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

        entries = allEntries.filter(function (x) { return x.userId === uid; });
        friendEntries = allEntries.filter(function (x) { return x.userId !== uid; });

        selectedPlayer = players[0] || '';
        selectedLocation = primaryLocations[0] || locations[0] || '';

        renderPlayerChips();
        renderLocationButtons();
        syncPlayerFilter();
        syncLocationFilters();
        renderFriendsTab();
        renderSettings();
        if (activeTab === 'feed') renderFeed();
        if (activeTab === 'overview') renderOverview();
        checkLocalImportBanner();
        await loadGroups();
      }

      function checkLocalImportBanner() {
        var banner = document.getElementById('localImportBanner');
        var hasLocal = safeReadLS(LS_ENTRIES, []).length > 0 || safeReadLS(LS_PLAYERS, []).length > 0 || safeReadLS(LS_LOCATIONS, []).length > 0;
        var cloudEmpty = entries.length === 0 && players.length === 0 && locations.length === 0;
        banner.classList.toggle('hidden', !(hasLocal && cloudEmpty));
      }

      async function onSignedIn(user) {
        currentUser = user;
        myProfile = await ensureProfile(user);
        var displayName = myProfile.display_name || user.email.split('@')[0];
        document.getElementById('sidebarUserName').textContent = displayName;
        document.getElementById('mobileUserName').textContent = displayName;
        document.getElementById('myFriendCodeDisplay').textContent = myProfile.friend_code || 'TRK-------';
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
              activeGroupId = joinRes.data;
              switchTab('group-detail');
              var myMemberRow = (groupMemberRowsMap[activeGroupId] || []).find(function (m) { return m.user_id === currentUser.id; });
              if (!myMemberRow || !(Number(myMemberRow.planned_budget) > 0)) {
                syncGmModeBtns((myMemberRow && myMemberRow.tracking_mode) || 'trip_total');
                gmPlannedBudgetInput.value = '';
                groupModeModal.classList.remove('hidden');
                groupModeModal.classList.add('flex');
              }
            }
            showToast('Gruppe beigetreten!');
          } catch (joinErr) {
            showToast('Link ungültig oder abgelaufen');
            window.history.replaceState({}, document.title, window.location.pathname);
          }
        }
      }

      sb.auth.onAuthStateChange(async function (event, session) {
        if (session && session.user && (!currentUser || currentUser.id !== session.user.id)) {
          await onSignedIn(session.user);
        } else if (event === 'SIGNED_OUT') {
          currentUser = null;
          appShell.classList.add('hidden');
          authScreen.classList.remove('hidden');
        }
      });

      (async function initAuth() {
        var sess = await sb.auth.getSession();
        if (sess.data && sess.data.session && sess.data.session.user) {
          await onSignedIn(sess.data.session.user);
        }
      })();

      // --- FRIENDS LOGIC ---
      document.getElementById('copyFriendCodeBtn').addEventListener('click', async function () {
        var code = ((myProfile && myProfile.friend_code) || document.getElementById('myFriendCodeDisplay').textContent || '').trim();
        if (!code || (code.indexOf('-') === -1 && code.indexOf('TRK') === -1)) {
          showToast('Kein Code verfügbar');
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
          showToast(ok ? 'Code kopiert: ' + code : 'Kopieren blockiert – bitte manuell markieren');
        } catch (err2) {
          showToast('Kopieren nicht möglich');
        }
      });

      document.getElementById('addFriendForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        if (!currentUser) return;
        var inp = document.getElementById('friendCodeInput');
        var code = (inp.value || '').trim().toUpperCase();
        if (!code) return;

        var btn = document.getElementById('addFriendBtn');
        btn.disabled = true;
        try {
          var lookup = await sb.rpc('lookup_profile_by_friend_code', { target_code: code });
          if (lookup.error) throw lookup.error;
          var target = lookup.data && lookup.data[0];
          if (!target) { showToast('Kein Account mit diesem Code gefunden'); return; }
          if (target.id === currentUser.id) { showToast('Du kannst dich nicht selbst adden'); return; }

          var existing = friendships.find(function (f) {
            return (f.requester_id === currentUser.id && f.addressee_id === target.id) ||
                   (f.requester_id === target.id && f.addressee_id === currentUser.id);
          });
          if (existing) {
            showToast(existing.status === 'accepted' ? 'Bereits befreundet' : 'Anfrage existiert bereits');
            return;
          }

          var ins = await sb.from('friendships').insert({
            requester_id: currentUser.id,
            addressee_id: target.id,
            status: 'pending'
          });
          if (ins.error) throw ins.error;
          inp.value = '';
          await loadAllData();
          showToast('Anfrage an ' + (target.display_name || code) + ' gesendet');
        } catch (err) {
          showToast('Anfrage fehlgeschlagen');
        } finally {
          btn.disabled = false;
        }
      });

      function getAcceptedFriendsPool() {
        var uid = currentUser ? currentUser.id : '';
        var accepted = friendships.filter(function (f) { return f.status === 'accepted'; });
        var acceptedIds = accepted.map(function (f) { return f.requester_id === uid ? f.addressee_id : f.requester_id; });
        var baseEntries = friendEntries.filter(function (x) {
          return acceptedIds.indexOf(x.userId) !== -1 && isPrivateOrCompletedTripEntry(x);
        });
        return { accepted: accepted, acceptedIds: acceptedIds, entries: baseEntries };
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
          var prof = friendProfilesMap[peerId] || { display_name: 'Freund' };
          return { id: peerId, name: prof.display_name || 'Freund' };
        }).sort(function (a, b) { return a.name.localeCompare(b.name, 'de'); });

        fFriend.innerHTML = '<option value="all">Alle Freunde</option>' + friendOpts.map(function (fo) {
          return '<option value="' + escapeHtml(fo.id) + '">' + escapeHtml(fo.name) + '</option>';
        }).join('');
        var validFriendIds = friendOpts.map(function (fo) { return fo.id; });
        fFriend.value = validFriendIds.indexOf(prevFriend) !== -1 ? prevFriend : 'all';

        // 2. Basis nach Freund
        var activeFriend = fFriend.value;
        var byFriend = pool.entries.filter(function (item) {
          return activeFriend === 'all' || item.userId === activeFriend;
        });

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

        return pool.entries.filter(function (item) {
          if (fFriend !== 'all' && item.userId !== fFriend) return false;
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

      function renderFriendsTab() {
        var uid = currentUser ? currentUser.id : '';
        var incoming = friendships.filter(function (f) { return f.addressee_id === uid && f.status === 'pending'; });
        var outgoing = friendships.filter(function (f) { return f.requester_id === uid && f.status === 'pending'; });
        var accepted = friendships.filter(function (f) { return f.status === 'accepted'; });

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
            var p = friendProfilesMap[f.requester_id] || {};
            html += '<div class="flex items-center justify-between gap-3 py-2.5 text-xs">' +
              '<div><span class="font-semibold text-zinc-100">' + escapeHtml(p.display_name || 'User') + '</span> <span class="font-mono text-[10px] text-zinc-500">' + escapeHtml(p.friend_code || '') + '</span> <span class="ml-1 text-emerald-400">· Eingehend</span></div>' +
              '<div class="flex gap-2">' +
                '<button type="button" data-accept-friend="' + f.id + '" class="accept-friend rounded-lg border border-emerald-500 bg-emerald-500/20 px-3 py-1 font-semibold text-emerald-300 hover:bg-emerald-500/30">Annehmen</button>' +
                '<button type="button" data-decline-friend="' + f.id + '" class="decline-friend rounded-lg border border-zinc-700 bg-[#0a0a0c] px-3 py-1 text-zinc-400 hover:text-rose-300">Ablehnen</button>' +
              '</div>' +
            '</div>';
          });
          outgoing.forEach(function (f) {
            var p = friendProfilesMap[f.addressee_id] || {};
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
              var p = friendProfilesMap[peerId] || { display_name: 'Freund', friend_code: '' };
              var rawName = (p.display_name || 'Freund').trim();
              var initials = rawName.slice(0, 2).toUpperCase();

              var sharedTripIds = {};
              (userGroups || []).forEach(function (g) {
                var mIds = groupMembersMap[g.id] || [];
                if (mIds.indexOf(uid) !== -1 && mIds.indexOf(peerId) !== -1) {
                  sharedTripIds[g.id] = true;
                }
              });
              var tripCount = Object.keys(sharedTripIds).length;

              var peerItems = friendEntries.filter(function (x) { return x.userId === peerId; });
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
        var acceptedIds = accepted.map(function (f) { return f.requester_id === uid ? f.addressee_id : f.requester_id; });
        var allAcceptedEntries = getFilteredFriendsEntries();
        syncFriendsFilterVisuals(allAcceptedEntries.length);

        var selectedFriendId = (document.getElementById('friendsFriendFilter') && document.getElementById('friendsFriendFilter').value) || 'all';
        var visibleAccepted = selectedFriendId === 'all'
          ? accepted
          : accepted.filter(function (f) {
              var peerId = f.requester_id === uid ? f.addressee_id : f.requester_id;
              return peerId === selectedFriendId;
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
          var prof = friendProfilesMap[peerId] || { id: peerId, display_name: 'Freund', friend_code: '' };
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
        if (currentUser && selectedFriendId === 'all') {
          var fTimeVal = (document.getElementById('friendsTimeFilter') && document.getElementById('friendsTimeFilter').value) || 'all';
          var fLocVal = (document.getElementById('friendsLocationFilter') && document.getElementById('friendsLocationFilter').value) || 'all';
          var fGameVal = (document.getElementById('friendsGameFilter') && document.getElementById('friendsGameFilter').value) || 'all';
          var now = new Date();
          var myItems = entries.filter(function (x) {
            if (!isPrivateOrCompletedTripEntry(x)) return false;
            if (!matchesTimeFilter(x, fTimeVal, now)) return false;
            if (fLocVal !== 'all' && x.location !== fLocVal) return false;
            if (fGameVal !== 'all') {
              var cleanGame = String(x.note || '').replace(/\s*\(Split\)$/i, '').trim();
              if (cleanGame !== fGameVal) return false;
            }
            return true;
          });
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
              id: currentUser.id,
              display_name: (myProfile && myProfile.display_name) || 'Du',
              friend_code: (myProfile && myProfile.friend_code) || ''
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

          return (
            '<button type="button" data-friend-stats="' + escapeHtml(r.peerId) + '" class="friend-stat-row flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors ' + rankBg + '">' +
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
            '</button>'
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
          showToast('Anfrage abgelehnt');
          return;
        }
        var can = e.target.closest('.cancel-friend');
        if (can) {
          await sb.from('friendships').delete().eq('id', can.getAttribute('data-cancel-friend'));
          await loadAllData();
          showToast('Anfrage zurückgezogen');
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
              showToast('Kopieren nicht möglich');
            }
            return;
          }
          var btn = e.target.closest('.remove-friend');
          if (!btn) return;
          var friendshipId = btn.getAttribute('data-remove-friend');
          var name = btn.getAttribute('data-remove-name') || 'Freund';
          openConfirm('Freund entfernen?', name + ' wird aus deiner Freundesliste entfernt.', async function () {
            var del = await sb.from('friendships').delete().eq('id', friendshipId);
            if (del.error) { showToast('Fehler: ' + del.error.message); return; }
            await loadAllData();
            showToast('Freund entfernt');
          });
        });
      }


      document.getElementById('friendsStatsList').addEventListener('click', function (e) {
        var row = e.target.closest('.friend-stat-row');
        if (!row) return;
        var peerId = row.getAttribute('data-friend-stats');
        if (peerId === '__ME__') {
          var myName = (myProfile && myProfile.display_name) || (currentLang === 'en' ? 'You' : 'Du');
          var myCode = (myProfile && myProfile.friend_code) || '';
          openStatsModal(myName, (currentLang === 'en' ? 'You' : 'Du') + (myCode ? ' · ' + myCode : ''), entries);
          return;
        }
        var prof = friendProfilesMap[peerId] || { display_name: 'Freund' };
        var items = friendEntries.filter(function (x) { return x.userId === peerId; });
        openStatsModal(prof.display_name || 'Freund', (currentLang === 'en' ? 'Friend' : 'Freund') + ' · ' + (prof.friend_code || ''), items);
      });

      // --- MODAL ---
      function openStatsModal(title, badgeText, list, subtitleText) {
        var dep = 0, res = 0, base = 0, byLoc = {};
        list.forEach(function (x) {
          dep += Number(x.amount) || 0;
          if (!byLoc[x.location]) byLoc[x.location] = { dep: 0, res: 0, base: 0 };
          byLoc[x.location].dep += Number(x.amount) || 0;
          if (x.result !== null && x.result !== undefined) {
            res += Number(x.result) || 0;
            base += Number(x.amount) || 0;
            byLoc[x.location].res += Number(x.result) || 0;
            byLoc[x.location].base += Number(x.amount) || 0;
          }
        });
        var net = res - base;
        document.getElementById('playerModalName').textContent = title;
        document.getElementById('playerModalBadge').textContent = badgeText;
        var subEl = document.getElementById('playerModalSubtitle');
        if (subEl) {
          var rawSub = subtitleText || 'Alle Zeit · Alle Anbieter · Alle Spiele';
          var parts = String(rawSub).split('·').map(function (p) { return p.trim(); }).filter(Boolean);
          subEl.innerHTML = parts.map(function (part) {
            return '<span class="inline-flex items-center rounded-md border border-zinc-700/90 bg-[#0a0a0c] px-2.5 py-0.5 text-xs font-medium tracking-tight text-zinc-200">' +
              escapeHtml(part) +
            '</span>';
          }).join('');
        }
        animateNumber(document.getElementById('pStatDeposit'), dep, false);
        animateNumber(document.getElementById('pStatResults'), res, false);
        var netEl = document.getElementById('pStatNet');
        netEl.className = 'mt-1.5 text-base font-semibold tabular-nums ' + (net >= 0 ? 'text-emerald-300' : 'text-rose-300');
        animateNumber(netEl, net, true);
        document.getElementById('pStatCount').textContent = String(list.length);
        animateNumber(document.getElementById('pStatAvg'), list.length ? dep / list.length : 0, false);
        renderTrendSvg('playerTrendChart', 'playerChartBadge', list);

        var locKeys = Object.keys(byLoc);
        document.getElementById('playerLocationBreakdown').innerHTML = locKeys.length ? locKeys.map(function (k) {
          var lNet = byLoc[k].res - byLoc[k].base;
          return '<div class="flex items-center justify-between px-3.5 py-2.5 text-xs">' +
            '<span class="font-medium text-zinc-200">' + escapeHtml(k) + '</span>' +
            '<span class="tabular-nums ' + (lNet >= 0 ? 'text-emerald-300' : 'text-rose-300') + '">' + formatSignedEur(lNet) + '</span>' +
          '</div>';
        }).join('') : '<div class="p-3 text-xs text-zinc-500">Keine Daten</div>';

        document.getElementById('playerRecentEntries').innerHTML = list.slice(0, 10).map(function (x) {
          var resPart = (x.result !== null && x.result !== undefined)
            ? ' · <span class="text-amber-400">Aus: ' + formatEur(x.result) + '</span>'
            : '';
          return '<div class="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-[#0a0a0c] px-3.5 py-2.5 text-xs">' +
            '<div class="min-w-0 truncate"><span class="font-medium text-zinc-200">' + escapeHtml(x.location) + '</span>' +
            (x.note ? ' · <span class="text-zinc-400">' + escapeHtml(x.note) + '</span>' : '') +
            ' <span class="text-[10px] text-zinc-500">' + formatDateTime(x.timestamp) + '</span></div>' +
            '<span class="shrink-0 tabular-nums text-sky-400">-' + formatEur(x.amount) + resPart + '</span>' +
          '</div>';
        }).join('') || '<div class="text-xs text-zinc-500">Keine Einträge</div>';

        playerStatsModal.classList.remove('hidden');
        playerStatsModal.classList.add('flex');
      }

      function closePlayerModal() {
        playerStatsModal.classList.add('hidden');
        playerStatsModal.classList.remove('flex');
      }
      document.getElementById('closePlayerModalBtn').addEventListener('click', closePlayerModal);
      document.getElementById('closePlayerModalFooterBtn').addEventListener('click', closePlayerModal);
      playerStatsModal.addEventListener('click', function (e) { if (e.target === playerStatsModal) closePlayerModal(); });

      // --- NAVIGATION & TABS ---
      function openConfirm(title, desc, onConfirm) {
        document.getElementById('confirmModalTitle').textContent = title;
        document.getElementById('confirmModalDesc').textContent = desc;
        pendingConfirmCallback = onConfirm;
        confirmModal.classList.remove('hidden');
        confirmModal.classList.add('flex');
      }
      function closeConfirm() {
        confirmModal.classList.add('hidden');
        confirmModal.classList.remove('flex');
        pendingConfirmCallback = null;
      }
      document.getElementById('confirmCancelBtn').addEventListener('click', closeConfirm);
      document.getElementById('confirmDeleteBtn').addEventListener('click', function () {
        var cb = pendingConfirmCallback;
        closeConfirm();
        if (typeof cb === 'function') cb();
      });

      function switchTab(tab) {
        if (tab === activeTab && !document.getElementById('tab-' + tab).classList.contains('hidden')) return;
        var oldIdx = TAB_ORDER.indexOf(activeTab), newIdx = TAB_ORDER.indexOf(tab);
        var slideClass = newIdx >= oldIdx ? 'tab-slide-right' : 'tab-slide-left';
        activeTab = tab;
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
        if (tab === 'group-detail' && activeGroupId) renderGroupDetail(activeGroupId);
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
        if (!players.length) { playerChipsEl.innerHTML = ''; noPlayersHintEl.classList.remove('hidden'); selectedPlayer = ''; entryPlayerInput.value = ''; return; }
        noPlayersHintEl.classList.add('hidden');
        if (!selectedPlayer || players.indexOf(selectedPlayer) === -1) selectedPlayer = players[0];
        entryPlayerInput.value = selectedPlayer;
        playerChipsEl.innerHTML = players.map(function (p) {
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
        if (!locations.length) {
          noLocationsHintEl.classList.remove('hidden'); primaryLocationBtnsEl.classList.add('hidden'); primaryLocationBtnsEl.innerHTML = '';
          toggleMoreLocationsBtn.classList.add('hidden'); secondaryLocationsBoxEl.classList.add('hidden'); selectedLocation = ''; entryLocationInput.value = ''; return;
        }
        noLocationsHintEl.classList.add('hidden');
        if (!selectedLocation || locations.indexOf(selectedLocation) === -1) selectedLocation = primaryLocations[0] || locations[0] || '';
        entryLocationInput.value = selectedLocation;
        syncEntryNoteFieldLabel(selectedLocation);
        var activePrimaries = primaryLocations.filter(function (l) { return locations.indexOf(l) !== -1; }).slice(0, MAX_PRIMARY_LOCATIONS);
        if (activePrimaries.length > 0) {
          primaryLocationBtnsEl.classList.remove('hidden');
          var cols = activePrimaries.length === 2 ? 'grid-cols-2' : (activePrimaries.length >= 3 ? 'grid-cols-3' : 'grid-cols-1');
          primaryLocationBtnsEl.className = 'grid gap-2.5 ' + cols + ' md:flex md:flex-wrap md:justify-center md:gap-2';
          primaryLocationBtnsEl.innerHTML = activePrimaries.map(function (loc) {
            var active = loc === selectedLocation ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-200 hover:border-zinc-600';
            return '<button type="button" data-loc="' + escapeHtml(loc) + '" class="loc-btn truncate rounded-xl border px-2 py-3 text-center text-sm font-semibold md:px-5 md:py-2 md:text-xs ' + active + '">' + escapeHtml(loc) + '</button>';
          }).join('');
        } else { primaryLocationBtnsEl.classList.add('hidden'); primaryLocationBtnsEl.innerHTML = ''; }
        var extraLocs = locations.filter(function (l) { return activePrimaries.indexOf(l) === -1; });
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
        if (!val || !currentUser) return;
        if (locations.indexOf(val) === -1) {
          var res = await sb.from('locations').insert({ user_id: currentUser.id, name: val, is_primary: false });
          if (res.error) { showToast('Fehler beim Speichern'); return; }
          locations.push(val);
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

      function getAllGames() {
        var map = {};
        games.forEach(function (g) { if (g) map[g] = true; });
        entries.forEach(function (e) { if (e.note) map[e.note] = true; });
        return Object.keys(map);
      }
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
        if (!currentUser || !selectedPlayer || !selectedLocation) return;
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
          if (note && games.indexOf(note) === -1) { await sb.from('games').insert({ user_id: currentUser.id, name: note }); games.unshift(note); }
          var res = await sb.from('entries').insert({
            user_id: currentUser.id, player_name: selectedPlayer, type: 'deposit',
            amount: roundCents(amount), location_name: selectedLocation, note: note,
            result: result !== null ? roundCents(result) : null, timestamp: new Date().toISOString()
          }).select().single();
          if (res.error) throw res.error;
          entries.unshift({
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
        var opts = '<option value="all">Alle Anbieter</option>' + locations.map(function (l) { return '<option value="' + escapeHtml(l) + '">' + escapeHtml(l) + '</option>'; }).join('');
        var fLoc = document.getElementById('feedLocationFilter'), sLoc = document.getElementById('statsLocationFilter');
        var prevF = fLoc.value, prevS = sLoc.value;
        fLoc.innerHTML = opts; sLoc.innerHTML = opts;
        if (locations.indexOf(prevF) !== -1) fLoc.value = prevF;
        if (locations.indexOf(prevS) !== -1) sLoc.value = prevS;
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
      function matchesTimeFilter(item, tFilter, now) {
        if (tFilter === 'today') {
          return new Date(item.timestamp).toDateString() === now.toDateString();
        }
        if (tFilter === 'month') {
          var d = new Date(item.timestamp);
          return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
        }
        return true;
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
        var byTime = entries.filter(function (item) {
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
      function syncStatsDependentFilters() {
        var sTime = document.getElementById('statsTimeFilter');
        var sLoc = document.getElementById('statsLocationFilter');
        var sGame = document.getElementById('statsGameFilter');
        if (!sTime || !sLoc || !sGame) return;

        var tFilter = sTime.value || 'all';
        var prevLoc = sLoc.value || 'all';
        var prevGame = sGame.value || 'all';
        var now = new Date();

        // 1. Basis: eigene private / abgeschlossene Trip-Einträge im gewählten Zeitraum
        var byTime = entries.filter(function (item) {
          return isPrivateOrCompletedTripEntry(item) && matchesTimeFilter(item, tFilter, now);
        });

        // 2. Anbieter-Dropdown anhand des Zeitraums befüllen
        var locSet = {};
        byTime.forEach(function (item) {
          if (item.location) locSet[item.location] = true;
        });
        var availLocs = Object.keys(locSet).sort(function (a, b) { return a.localeCompare(b, 'de'); });
        sLoc.innerHTML = '<option value="all">Alle Anbieter</option>' + availLocs.map(function (l) {
          return '<option value="' + escapeHtml(l) + '">' + escapeHtml(l) + '</option>';
        }).join('');
        sLoc.value = availLocs.indexOf(prevLoc) !== -1 ? prevLoc : 'all';

        // 3. Spiele-Dropdown anhand von Zeitraum + gewähltem Anbieter befüllen
        var activeLoc = sLoc.value;
        var gameSet = {};
        byTime.forEach(function (item) {
          if (activeLoc !== 'all' && item.location !== activeLoc) return;
          var cleanGame = String(item.note || '').replace(/\s*\(Split\)$/i, '').trim();
          if (cleanGame) gameSet[cleanGame] = true;
        });
        var availGames = Object.keys(gameSet).sort(function (a, b) { return a.localeCompare(b, 'de'); });
        sGame.innerHTML = '<option value="all">Alle Spiele</option>' + availGames.map(function (g) {
          return '<option value="' + escapeHtml(g) + '">' + escapeHtml(g) + '</option>';
        }).join('');
        sGame.value = availGames.indexOf(prevGame) !== -1 ? prevGame : 'all';
      }

      var sTimeEl = document.getElementById('statsTimeFilter');
      var sLocEl = document.getElementById('statsLocationFilter');
      var sGameEl = document.getElementById('statsGameFilter');
      var resetStatsBtn = document.getElementById('resetStatsFiltersBtn');

      if (sTimeEl) {
        sTimeEl.addEventListener('change', function () {
          syncStatsDependentFilters();
          renderOverview();
        });
      }
      if (sLocEl) {
        sLocEl.addEventListener('change', function () {
          syncStatsDependentFilters();
          renderOverview();
        });
      }
      if (sGameEl) {
        sGameEl.addEventListener('change', renderOverview);
      }
      if (resetStatsBtn) {
        resetStatsBtn.addEventListener('click', function () {
          if (sTimeEl) sTimeEl.value = 'all';
          if (sLocEl) sLocEl.value = 'all';
          if (sGameEl) sGameEl.value = 'all';
          syncStatsDependentFilters();
          renderOverview();
          showToast('Filter zurückgesetzt');
        });
      }

      function isPrivateOrCompletedTripEntry(x) {
        return !x.groupId || x.entryType === 'trip_summary';
      }

      function renderFeed() {
        syncFeedDependentFilters();
        var tFilter = (document.getElementById('feedTimeFilter') && document.getElementById('feedTimeFilter').value) || 'all';
        var lFilter = (document.getElementById('feedLocationFilter') && document.getElementById('feedLocationFilter').value) || 'all';
        var gFilter = (document.getElementById('feedGameFilter') && document.getElementById('feedGameFilter').value) || 'all';
        var now = new Date();
        var list = entries.filter(function (item) {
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
          if (!currentUser || (!settleBetId && !settleSplitGroupId)) return;
          var isSplitMode = Boolean(settleSplitGroupId);
          var grpItems = isSplitMode
            ? entries.filter(function (x) { return x.splitGroupId === settleSplitGroupId; })
            : [];
          var target = isSplitMode
            ? grpItems[0]
            : entries.find(function (x) { return x.id === settleBetId; });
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
                .eq('user_id', currentUser.id);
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
              .eq('user_id', currentUser.id);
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
            var grpRows = entries.filter(function (x) { return x.splitGroupId === settleSplitGroupId; });
            if (!grpRows.length) return;
            checkItem = {
              amount: grpRows.reduce(function (a, x) { return a + (Number(x.amount) || 0); }, 0),
              note: String(grpRows[0].note || '').replace(/\s*\(Split\)$/i, '').trim()
            };
          } else if (settleBetId) {
            checkItem = entries.find(function (x) { return x.id === settleBetId; }) || null;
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
          var target = entries.find(function (x) { return x.id === sid; });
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
          var grpItems = entries.filter(function (x) { return x.splitGroupId === gid; });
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
            await sb.from('entries').delete().eq('split_group_id', gid).eq('user_id', currentUser.id);
            entries = entries.filter(function (x) { return x.splitGroupId !== gid; });
            renderFeed(); renderOverview(); showToast('Gelöscht');
          });
          return;
        }
        var btn = e.target.closest('.del-entry');
        if (!btn) return;
        var id = btn.getAttribute('data-del');
        openConfirm('Eintrag löschen?', 'Dieser Eintrag wird dauerhaft entfernt.', async function () {
          await sb.from('entries').delete().eq('id', id).eq('user_id', currentUser.id);
          entries = entries.filter(function (x) { return x.id !== id; });
          renderFeed(); renderOverview(); showToast('Gelöscht');
        });
      });

      function renderTrendSvg(targetId, badgeId, items) {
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

      function getFilteredStatsEntries() {
        var tFilter = (document.getElementById('statsTimeFilter') && document.getElementById('statsTimeFilter').value) || 'all';
        var lFilter = (document.getElementById('statsLocationFilter') && document.getElementById('statsLocationFilter').value) || 'all';
        var gFilter = (document.getElementById('statsGameFilter') && document.getElementById('statsGameFilter').value) || 'all';
        var now = new Date();
        return entries.filter(function (item) {
          if (!isPrivateOrCompletedTripEntry(item)) return false;
          if (lFilter !== 'all' && item.location !== lFilter) return false;
          if (gFilter !== 'all') {
            var itemNote = String(item.note || '').replace(/\s*\(Split\)$/i, '').trim();
            if (itemNote !== gFilter) return false;
          }
          if (tFilter === 'today') return new Date(item.timestamp).toDateString() === now.toDateString();
          if (tFilter === 'month') { var d2 = new Date(item.timestamp); return d2.getMonth() === now.getMonth() && d2.getFullYear() === now.getFullYear(); }
          return true;
        });
      }

      function syncStatsFilterVisuals(filteredCount) {
        var sTime = document.getElementById('statsTimeFilter');
        var sLoc = document.getElementById('statsLocationFilter');
        var sGame = document.getElementById('statsGameFilter');
        var resetBtn = document.getElementById('resetStatsFiltersBtn');
        var bar = document.getElementById('statsActiveFilterBar');
        var summaryEl = document.getElementById('statsActiveFilterSummary');
        var countEl = document.getElementById('statsActiveFilterCount');

        var activeParts = [];
        [sTime, sLoc, sGame].forEach(function (sel) {
          if (!sel) return;
          sel.classList.remove('active-emerald', 'border-emerald-500/60');
          var isActive = sel.value !== 'all';
          if (isActive && sel.selectedOptions && sel.selectedOptions[0]) {
            activeParts.push(sel.selectedOptions[0].textContent);
          }
        });

        var hasAnyFilter = activeParts.length > 0;
        if (resetBtn) {
          resetBtn.classList.remove('active-emerald', 'border-emerald-500/50', 'bg-emerald-500/15', 'text-emerald-300');
        }

        if (bar) {
          bar.classList.toggle('hidden', !hasAnyFilter);
          bar.classList.toggle('flex', hasAnyFilter);
          if (hasAnyFilter) {
            if (summaryEl) summaryEl.textContent = 'Aktiv: ' + activeParts.join(' · ');
            if (countEl) countEl.textContent = filteredCount + (filteredCount === 1 ? ' Treffer' : ' Treffer');
          }
        }
      }

      function renderOverview() {
        syncStatsDependentFilters();
        var list = getFilteredStatsEntries(), totalDep = 0, totalRes = 0, baseDep = 0, hasRes = false;
        syncStatsFilterVisuals(list.length);
        list.forEach(function (x) { totalDep += Number(x.amount) || 0; if (x.result !== null && x.result !== undefined) { hasRes = true; totalRes += Number(x.result) || 0; baseDep += Number(x.amount) || 0; } });
        animateNumber(document.getElementById('statGroupDeposit'), totalDep, false);
        document.getElementById('statGroupCount').textContent = list.length + (list.length === 1 ? ' Eintrag' : ' Einträge');
        animateNumber(document.getElementById('statGroupResults'), totalRes, false);
        var banner = document.getElementById('statResultsBanner');
        if (hasRes) {
          banner.classList.remove('hidden');
          var net = totalRes - baseDep, netEl = document.getElementById('statResultsNet');
          netEl.className = 'mt-1 text-lg font-semibold tabular-nums ' + (net >= 0 ? 'text-emerald-300' : 'text-rose-300');
          animateNumber(netEl, net, true); animateNumber(document.getElementById('statResultsBase'), baseDep, false);
        } else { banner.classList.add('hidden'); }
        renderTrendSvg('groupTrendChart', 'groupChartBadge', list);
        var map = {};
        list.forEach(function (x) {
          if (!map[x.player]) map[x.player] = { name: x.player, dep: 0, res: 0, base: 0, count: 0 };
          map[x.player].dep += Number(x.amount) || 0; map[x.player].count += 1;
          if (x.result !== null && x.result !== undefined) { map[x.player].res += Number(x.result) || 0; map[x.player].base += Number(x.amount) || 0; }
        });
        var rows = Object.keys(map).map(function (k) { return map[k]; }).sort(function (a, b) { return (b.res - b.base) - (a.res - a.base); });
        var lb = document.getElementById('leaderboardList');
        if (!rows.length) { lb.innerHTML = '<div class="p-5 text-center text-xs text-zinc-500">Noch keine Spieler-Statistiken vorhanden.</div>'; return; }
        lb.innerHTML = rows.map(function (r, idx) {
          var net = r.res - r.base;
          return '<button type="button" data-player-stats="' + escapeHtml(r.name) + '" class="player-stat-row flex w-full items-center justify-between px-4 py-3.5 text-left hover:bg-zinc-800/50"><div class="flex items-center gap-3"><span class="w-5 text-xs font-semibold text-zinc-500">' + (idx + 1) + '.</span><div><p class="text-sm font-semibold text-zinc-100">' + escapeHtml(r.name) + '</p><p class="text-[11px] text-zinc-500">Einzahlungen: ' + formatEur(r.dep) + ' · ' + r.count + 'x</p></div></div><span class="text-sm font-semibold tabular-nums ' + (net >= 0 ? 'text-emerald-300' : 'text-rose-300') + '">' + formatSignedEur(net) + '</span></button>';
        }).join('');
      }

      document.getElementById('leaderboardList').addEventListener('click', function (e) {
        var row = e.target.closest('.player-stat-row');
        if (!row) return;
        var name = row.getAttribute('data-player-stats');

        var sTime = document.getElementById('statsTimeFilter');
        var sLoc = document.getElementById('statsLocationFilter');
        var sGame = document.getElementById('statsGameFilter');

        var tLabel = sTime && sTime.selectedOptions[0] ? sTime.selectedOptions[0].textContent : 'Alle Zeit';
        var lLabel = sLoc && sLoc.selectedOptions[0] ? sLoc.selectedOptions[0].textContent : 'Alle Anbieter';
        var gLabel = sGame && sGame.selectedOptions[0] ? sGame.selectedOptions[0].textContent : 'Alle Spiele';
        var subtitle = tLabel + ' · ' + lLabel + ' · ' + gLabel;

        openStatsModal(
          name,
          'Statistik',
          getFilteredStatsEntries().filter(function (x) { return x.player === name; }),
          subtitle
        );
      });

      function renderSettings() {
        document.getElementById('settingsPlayersList').innerHTML = players.length ? players.map(function (p) { return '<li class="flex items-center justify-between py-2.5 text-xs"><span class="font-medium text-zinc-200">' + escapeHtml(p) + '</span><button type="button" data-rm-player="' + escapeHtml(p) + '" class="rm-player text-zinc-500 hover:text-rose-300">Entfernen</button></li>'; }).join('') : '<li class="py-3 text-xs text-zinc-500">Noch keine Spieler angelegt.</li>';
        var countBadge = document.getElementById('primaryCountBadge');
        if (countBadge) { countBadge.textContent = primaryLocations.length + ' / ' + MAX_PRIMARY_LOCATIONS + ' Standard'; countBadge.className = 'rounded-full border px-2.5 py-0.5 text-[11px] font-medium tabular-nums ' + (primaryLocations.length > 0 ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-400'); }
        document.getElementById('settingsLocationsList').innerHTML = locations.length ? locations.map(function (l) {
          var isPrimary = primaryLocations.indexOf(l) !== -1;
          return '<li class="flex items-center justify-between gap-2 py-2.5 text-xs"><span class="truncate font-medium text-zinc-200">' + escapeHtml(l) + '</span><div class="flex shrink-0 items-center gap-2"><button type="button" data-toggle-primary="' + escapeHtml(l) + '" class="toggle-primary rounded-lg border px-2.5 py-1 text-[11px] font-medium ' + (isPrimary ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-400 hover:border-zinc-600 hover:text-zinc-200') + '">' + (isPrimary ? '★ Standard' : '☆ Als Standard') + '</button><button type="button" data-rm-loc="' + escapeHtml(l) + '" class="rm-loc text-zinc-500 hover:text-rose-300">Entfernen</button></div></li>';
        }).join('') : '<li class="py-3 text-xs text-zinc-500">Noch keine Anbieter angelegt.</li>';
        document.getElementById('settingsGamesList').innerHTML = games.map(function (g) { return '<li class="flex items-center justify-between py-2 text-xs"><span class="text-zinc-200">' + escapeHtml(g) + '</span><button type="button" data-rm-game="' + escapeHtml(g) + '" class="rm-game text-zinc-500 hover:text-rose-300">Entfernen</button></li>'; }).join('');
      }

      document.getElementById('addPlayerForm').addEventListener('submit', async function (e) {
        e.preventDefault(); var inp = document.getElementById('newPlayerInput'), name = (inp.value || '').trim();
        if (!name || !currentUser) return;
        if (players.indexOf(name) === -1) {
          var res = await sb.from('players').insert({ user_id: currentUser.id, name: name });
          if (res.error) { showToast('Fehler: ' + res.error.message); return; }
          players.push(name); if (!selectedPlayer) selectedPlayer = name;
        }
        inp.value = ''; renderPlayerChips(); syncPlayerFilter(); renderSettings(); showToast('Spieler hinzugefügt');
      });
      document.getElementById('settingsPlayersList').addEventListener('click', async function (e) {
        var btn = e.target.closest('.rm-player'); if (!btn || !currentUser) return;
        var name = btn.getAttribute('data-rm-player');
        await sb.from('players').delete().eq('user_id', currentUser.id).eq('name', name);
        players = players.filter(function (p) { return p !== name; });
        renderPlayerChips(); syncPlayerFilter(); renderSettings();
      });
      document.getElementById('addLocationForm').addEventListener('submit', async function (e) {
        e.preventDefault(); var inp = document.getElementById('newLocationInput'), loc = (inp.value || '').trim();
        if (!loc || !currentUser) return;
        if (locations.indexOf(loc) === -1) {
          var res = await sb.from('locations').insert({ user_id: currentUser.id, name: loc, is_primary: false });
          if (res.error) { showToast('Fehler: ' + res.error.message); return; }
          locations.push(loc); if (!selectedLocation) selectedLocation = loc;
        }
        inp.value = ''; renderLocationButtons(); syncLocationFilters(); renderSettings(); showToast('Anbieter hinzugefügt');
      });
      document.getElementById('settingsLocationsList').addEventListener('click', async function (e) {
        if (!currentUser) return;
        var tBtn = e.target.closest('.toggle-primary');
        if (tBtn) {
          var targetLoc = tBtn.getAttribute('data-toggle-primary'), idx = primaryLocations.indexOf(targetLoc), newVal = idx === -1;
          if (newVal && primaryLocations.length >= MAX_PRIMARY_LOCATIONS) { showToast('Maximal 3 Standard-Anbieter möglich'); return; }
          await sb.from('locations').update({ is_primary: newVal }).eq('user_id', currentUser.id).eq('name', targetLoc);
          if (newVal) primaryLocations.push(targetLoc); else primaryLocations.splice(idx, 1);
          renderLocationButtons(); renderSettings(); return;
        }
        var btn = e.target.closest('.rm-loc'); if (!btn) return;
        var loc = btn.getAttribute('data-rm-loc');
        await sb.from('locations').delete().eq('user_id', currentUser.id).eq('name', loc);
        locations = locations.filter(function (l) { return l !== loc; }); primaryLocations = primaryLocations.filter(function (l) { return l !== loc; });
        renderLocationButtons(); syncLocationFilters(); renderSettings();
      });
      document.getElementById('addGameForm').addEventListener('submit', async function (e) {
        e.preventDefault(); var inp = document.getElementById('newGameInput'), g = (inp.value || '').trim();
        if (!g || !currentUser) return;
        if (games.indexOf(g) === -1) { await sb.from('games').insert({ user_id: currentUser.id, name: g }); games.unshift(g); }
        inp.value = ''; renderSettings(); showToast('Spiel hinzugefügt');
      });
      document.getElementById('settingsGamesList').addEventListener('click', async function (e) {
        var btn = e.target.closest('.rm-game'); if (!btn || !currentUser) return;
        var g = btn.getAttribute('data-rm-game');
        await sb.from('games').delete().eq('user_id', currentUser.id).eq('name', g);
        games = games.filter(function (x) { return x !== g; }); renderSettings();
      });

      document.getElementById('dismissLocalBtn').addEventListener('click', function () { document.getElementById('localImportBanner').classList.add('hidden'); });
      document.getElementById('importLocalBtn').addEventListener('click', async function () {
        if (!currentUser) return;
        var uid = currentUser.id;
        var pList = safeReadLS(LS_PLAYERS, []), lList = safeReadLS(LS_LOCATIONS, []), primList = safeReadLS(LS_PRIMARY, []), gList = safeReadLS(LS_GAMES, []), eList = safeReadLS(LS_ENTRIES, []);
        if (pList.length) await sb.from('players').insert(pList.map(function (n) { return { user_id: uid, name: n }; }));
        if (lList.length) await sb.from('locations').insert(lList.map(function (n) { return { user_id: uid, name: n, is_primary: primList.indexOf(n) !== -1 }; }));
        if (gList.length) await sb.from('games').insert(gList.map(function (n) { return { user_id: uid, name: n }; }));
        if (eList.length) await sb.from('entries').insert(eList.map(function (x) { return { user_id: uid, player_name: x.player || 'Spieler', type: x.type || 'deposit', amount: roundCents(x.amount || 0), location_name: x.location || 'Anbieter', note: x.note || '', result: x.result !== null && x.result !== undefined ? roundCents(x.result) : null, split_group_id: x.splitGroupId || null, timestamp: x.timestamp || new Date().toISOString() }; }));
        document.getElementById('localImportBanner').classList.add('hidden');
        await loadAllData(); showToast('Alte Daten übernommen!');
      });

      document.getElementById('exportBackupBtn').addEventListener('click', function () {
        var blob = new Blob([JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), players: players, locations: locations, primaryLocations: primaryLocations, games: games, entries: entries }, null, 2)], { type: 'application/json' });
        var url = URL.createObjectURL(blob), a = document.createElement('a');
        a.href = url; a.download = 'trackkit-backup-' + new Date().toISOString().slice(0, 10) + '.json';
        document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(url); showToast('Backup exportiert');
      });
      var importBackupInput = document.getElementById('importBackupInput');
      document.getElementById('importBackupBtn').addEventListener('click', function () { importBackupInput.click(); });
      importBackupInput.addEventListener('change', function (e) {
        var file = e.target.files && e.target.files[0]; if (!file || !currentUser) return;
        var reader = new FileReader();
        reader.onload = async function () {
          try {
            var data = JSON.parse(String(reader.result || '{}'));
            if (!Array.isArray(data.entries)) { showToast('Ungültiges Format'); return; }
            var uid = currentUser.id;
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
          if (!currentUser) return; var uid = currentUser.id;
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
        if (isSplit) { if (!splitSelectedLocation || locations.indexOf(splitSelectedLocation) === -1) splitSelectedLocation = primaryLocations[0] || locations[0] || ''; renderSplitUI(); }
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
        document.getElementById('splitPlayerChips').innerHTML = players.map(function (p) { return '<button type="button" data-split-player="' + escapeHtml(p) + '" class="split-p-chip rounded-full border px-3.5 py-2 text-xs font-semibold ' + (splitSelectedPlayers.indexOf(p) !== -1 ? 'active-emerald' : 'border-zinc-800 bg-[#0a0a0c] text-zinc-300') + '">' + escapeHtml(p) + '</button>'; }).join('');
        var prims = primaryLocations.filter(function (l) { return locations.indexOf(l) !== -1; }).slice(0, MAX_PRIMARY_LOCATIONS);
        var extras = locations.filter(function (l) { return prims.indexOf(l) === -1; });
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
        if (!currentUser || splitSelectedPlayers.length < 2 || !splitSelectedLocation) { showToast('Bitte Spieler & Anbieter wählen'); return; }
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
          return { user_id: currentUser.id, split_group_id: splitGroupId, player_name: p, type: 'deposit', amount: pAmt, location_name: splitSelectedLocation, note: note, result: pRes, timestamp: ts };
        });
        var res = await sb.from('entries').insert(rows).select();
        if (res.error) { showToast('Fehler beim Speichern'); return; }
        (res.data || []).forEach(function (row) { entries.unshift({ id: row.id, userId: row.user_id, splitGroupId: row.split_group_id, player: row.player_name, type: row.type, amount: Number(row.amount), location: row.location_name, note: row.note || '', result: row.result !== null ? Number(row.result) : null, timestamp: row.timestamp }); });
        document.getElementById('splitTotalAmount').value = ''; document.getElementById('splitTotalResult').value = ''; document.getElementById('splitNote').value = '';
        resetSplitEqual(); renderSplitSliders(); showToast('Split gespeichert');
      });

      // --- GRUPPEN-FUNKTION ---
      var userGroups = [];
      var groupMembersMap = {};        // { groupId: [user_id, ...] } nur 'accepted'
      var groupMemberRowsMap = {};     // { groupId: [memberRow, ...] } nur 'accepted'
      var groupPendingInvitesMap = {}; // { groupId: [user_id, ...] } nur 'pending'
      var myPendingGroupInvites = [];  // offene Einladungen an mich
      var activeGroupId = null;
      var activeGroupEntryAction = 'game_entry'; // 'reload' | 'final_cash_out' | 'sub_session' | 'game_entry'
      var selectedInviteFriendIds = [];

      async function loadGroups() {
        if (!currentUser) return;
        var uid = currentUser.id;
        var gRes = await sb.from('groups').select('*').order('created_at', { ascending: false });
        userGroups = gRes.data || [];
        var mRes = await sb.from('group_members').select('*');
        groupMembersMap = {};
        groupMemberRowsMap = {};
        groupPendingInvitesMap = {};
        myPendingGroupInvites = [];
        (mRes.data || []).forEach(function (m) {
          var st = m.status || 'accepted';
          if (st === 'pending') {
            if (!groupPendingInvitesMap[m.group_id]) groupPendingInvitesMap[m.group_id] = [];
            groupPendingInvitesMap[m.group_id].push(m.user_id);
            if (m.user_id === uid) myPendingGroupInvites.push(m);
          } else {
            if (!groupMembersMap[m.group_id]) groupMembersMap[m.group_id] = [];
            groupMembersMap[m.group_id].push(m.user_id);
            if (!groupMemberRowsMap[m.group_id]) groupMemberRowsMap[m.group_id] = [];
            groupMemberRowsMap[m.group_id].push(m);
          }
        });
        var grpBadgeDesk = document.getElementById('groupInviteBadgeDesktop');
        if (grpBadgeDesk) {
          if (myPendingGroupInvites.length > 0) {
            grpBadgeDesk.textContent = String(myPendingGroupInvites.length);
            grpBadgeDesk.classList.remove('hidden');
          } else {
            grpBadgeDesk.classList.add('hidden');
          }
        }
      }

      

      document.getElementById('openGroupsManageBtn').addEventListener('click', function () { switchTab('groups-manage'); });
      document.getElementById('openGroupsManageBtnMobile').addEventListener('click', function () { switchTab('groups-manage'); });
      document.getElementById('backToGroupsOverviewBtn').addEventListener('click', function () { switchTab('groups'); });
      document.getElementById('backFromGroupDetailBtn').addEventListener('click', function () { switchTab('groups'); });

      function renderCreateGroupFriends() {
        var uid = currentUser ? currentUser.id : '';
        var accepted = friendships.filter(function (f) { return f.status === 'accepted'; });
        var container = document.getElementById('createGroupFriendsChips');
        if (!accepted.length) {
          container.innerHTML = '<p class="text-xs text-zinc-500">Noch keine bestätigten Freunde zum Einladen vorhanden.</p>';
          return;
        }
        container.innerHTML = accepted.map(function (f) {
          var peerId = f.requester_id === uid ? f.addressee_id : f.requester_id;
          var prof = friendProfilesMap[peerId] || { display_name: 'Freund' };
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
    if (!currentUser) { showToast('Nicht eingeloggt'); return; }

    var nameInp = document.getElementById('newGroupNameInput');
    var gName = (nameInp && nameInp.value || '').trim();
    if (!gName) { showToast('Bitte Trip-Namen eingeben'); return; }

    var startDate = (document.getElementById('newGroupStartInput') && document.getElementById('newGroupStartInput').value) || null;
    var endDate = (document.getElementById('newGroupEndInput') && document.getElementById('newGroupEndInput').value) || null;
    var myMode = (document.getElementById('cgModeInput') && document.getElementById('cgModeInput').value) || 'trip_total';
    var myBudget = parseFloat(document.getElementById('cgPlannedBudgetInput') && document.getElementById('cgPlannedBudgetInput').value) || 0;

    var submitBtn = document.getElementById('createGroupSubmitBtn');
    if (submitBtn) submitBtn.disabled = true;

    try {
      var gIns = await sb.from('groups').insert({
        name: gName,
        owner_id: currentUser.id,
        start_date: startDate,
        end_date: endDate
      }).select().single();

      if (gIns.error || !gIns.data) throw gIns.error || new Error('Keine Gruppe zurückgegeben');
      var gid = gIns.data.id;

      var gmIns = await sb.from('group_members').insert([{
        group_id: gid,
        user_id: currentUser.id,
        role: 'owner',
        status: 'accepted',
        tracking_mode: myMode,
        planned_budget: roundCents(myBudget)
      }]);
      if (gmIns.error) throw gmIns.error;

      nameInp.value = '';
      await loadGroups();
      activeGroupId = gid;
      switchTab('group-detail');
      showToast('Casino Trip erstellt');
    } catch (err) {
      console.error('createGroupForm error:', err);
      showToast('Fehler beim Erstellen: ' + (err && err.message ? err.message : 'unbekannt'));
    } finally {
      if (submitBtn) submitBtn.disabled = false;
    }
  });
}

      async function renderGroupsList() {
        await loadGroups();
        var uid = currentUser ? currentUser.id : '';

        // Offene Einladungen anzeigen
        var invCard = document.getElementById('groupInvitesCard');
        var invList = document.getElementById('groupInvitesList');
        if (invCard && invList) {
          if (myPendingGroupInvites.length > 0) {
            invCard.classList.remove('hidden');
            invList.innerHTML = myPendingGroupInvites.map(function (inv) {
              var g = userGroups.find(function (x) { return x.id === inv.group_id; });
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
        var joinedGroups = userGroups.filter(function (g) {
          var isOwner = g.owner_id === uid;
          var isAcceptedMember = (groupMembersMap[g.id] || []).indexOf(uid) !== -1;
          return isOwner || isAcceptedMember;
        });

        var container = document.getElementById('groupsSelectionList');
        if (!joinedGroups.length) {
          container.innerHTML = '<div class="col-span-full rounded-2xl border border-zinc-800 bg-[#111115]/95 p-6 text-center text-xs text-zinc-500">Noch keine Casino Trips vorhanden. Klicke auf das <strong>+</strong> neben Casino Trips, um einen zu erstellen.</div>';
          return;
        }
        container.innerHTML = joinedGroups.map(function (g) {
          var mCount = (groupMembersMap[g.id] || []).length;
          return '<button type="button" data-open-group="' + escapeHtml(g.id) + '" class="open-group-card flex flex-col items-start justify-between gap-2 rounded-2xl border border-zinc-800 bg-[#111115]/95 p-4 text-left transition-colors hover:border-emerald-500/50 hover:bg-zinc-900/90">' +
            '<div class="flex w-full items-center justify-between gap-2">' +
              '<span class="truncate text-sm font-semibold text-zinc-100">' + escapeHtml(g.name) + '</span>' +
              '<svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 shrink-0 text-zinc-500" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="m9 18 6-6-6-6"/></svg>' +
            '</div>' +
            '<span class="rounded-full border border-zinc-800 bg-[#0a0a0c] px-2.5 py-0.5 text-[11px] font-medium text-zinc-400">' + mCount + (mCount === 1 ? ' Mitglied' : ' Mitglieder') + '</span>' +
          '</button>';
        }).join('');
      }

      var groupInvitesListEl = document.getElementById('groupInvitesList');
      if (groupInvitesListEl) {
        groupInvitesListEl.addEventListener('click', async function (e) {
          var acc = e.target.closest('.accept-group');
          if (acc) {
            var invId = acc.getAttribute('data-accept-group');
            var invRow = myPendingGroupInvites.find(function (x) { return x.id === invId; });
            await sb.from('group_members').update({ status: 'accepted' }).eq('id', invId);
            await loadGroups();
            if (invRow && invRow.group_id) {
              activeGroupId = invRow.group_id;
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
            showToast('Einladung abgelehnt');
          }
        });
      }

      document.getElementById('groupsSelectionList').addEventListener('click', function (e) {
        var card = e.target.closest('.open-group-card');
        if (!card) return;
        activeGroupId = card.getAttribute('data-open-group');
        switchTab('group-detail');
      });

      function renderGroupDetail(gid) {
        var g = userGroups.find(function (x) { return x.id === gid; });
        if (!g) { switchTab('groups'); return; }
        var memberIds = groupMembersMap[gid] || [];
        document.getElementById('groupDetailTitle').textContent = g.name;
        document.getElementById('groupDetailSubtitle').textContent = memberIds.length + (memberIds.length === 1 ? ' Mitglied' : ' Mitglieder');
        document.getElementById('singleGroupMembersBadge').textContent = memberIds.length + (memberIds.length === 1 ? ' Mitglied' : ' Mitglieder');

        var delBtn = document.getElementById('deleteGroupBtn');
        var invBtn = document.getElementById('toggleGroupInviteBtn');
        var isOwnerTop = currentUser && g.owner_id === currentUser.id;
        delBtn.classList.toggle('hidden', !isOwnerTop);
        if (invBtn) invBtn.classList.toggle('hidden', !isOwnerTop);

        var isClosed = g.status === 'closed';
        if (invBtn) invBtn.classList.toggle('hidden', !isOwnerTop || isClosed);
        var endTripBtn = document.getElementById('openEndTripModalBtn');
        if (endTripBtn) endTripBtn.classList.toggle('hidden', !isOwnerTop || isClosed);

        var allCombined = entries.concat(friendEntries).filter(function (x) {
          return memberIds.indexOf(x.userId) !== -1 && x.groupId === gid;
        });

        var rows = memberIds.map(function (mid) {
          var isMe = currentUser && mid === currentUser.id;
          var prof = isMe
            ? { display_name: (myProfile && myProfile.display_name) || 'Du', friend_code: (myProfile && myProfile.friend_code) || '' }
            : (friendProfilesMap[mid] || { display_name: 'Mitglied', friend_code: '' });
          var mRow = (groupMemberRowsMap[gid] || []).find(function (m) { return m.user_id === mid; });
          var items = allCombined.filter(function (x) { return x.userId === mid; });
          var st = calcMemberTripStats(mRow, items);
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
            overBudget: st.overBudget
          };
        }).sort(function (a, b) { return b.net - a.net; });

        var gDep = rows.reduce(function (a, r) { return a + r.dep; }, 0);
        var gRes = rows.reduce(function (a, r) { return a + r.res; }, 0);
        animateNumber(document.getElementById('statSingleGroupDeposit'), gDep, false);
        document.getElementById('statSingleGroupCount').textContent = allCombined.length + (allCombined.length === 1 ? ' Eintrag' : ' Einträge');
        animateNumber(document.getElementById('statSingleGroupResults'), gRes, false);
        renderTrendSvg('singleGroupTrendChart', 'singleGroupChartBadge', allCombined);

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
                '<p class="mt-0.5 text-[11px] text-zinc-500">Einsatz: ' + formatEur(r.dep) + ' · Raus: ' + formatEur(r.res) + overTag + '</p>' +
              '</div>' +
            '</div>' +
            '<span class="shrink-0 text-sm font-semibold tabular-nums ' + cls + '">' + formatSignedEur(r.net) + '</span>' +
          '</div>';
        }).join('');

        renderGroupMyTripControls(gid);
        renderGroupEntries(gid);
        renderGroupInviteModalList();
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
        if (!inviteChips || !activeGroupId || !currentUser) return;
        var memberIds = groupMembersMap[activeGroupId] || [];
        var pendingIds = groupPendingInvitesMap[activeGroupId] || [];
        var uid = currentUser.id;

        // Einladungslink aktualisieren
        var activeGroup = userGroups.find(function (x) { return x.id === activeGroupId; });
        if (groupInviteLinkInput) {
          groupInviteLinkInput.value = buildGroupInviteUrl(activeGroup) || 'Link wird geladen…';
        }

        var availableFriends = friendships.filter(function (f) {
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
          var prof = friendProfilesMap[peerId] || { display_name: 'Freund', friend_code: '' };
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
            showToast('Kein Link verfügbar');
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
            showToast('Bitte Link manuell kopieren');
          }
        });
      }

      document.getElementById('groupDetailInviteChips').addEventListener('click', async function (e) {
        var btn = e.target.closest('.add-member-chip');
        if (!btn || !activeGroupId) return;
        var fid = btn.getAttribute('data-add-member');
        var res = await sb.from('group_members').insert({
          group_id: activeGroupId,
          user_id: fid,
          role: 'member',
          status: 'pending'
        });
        if (res.error) {
          console.error('add member error:', res.error);
          showToast('Fehler beim Einladen: ' + res.error.message);
          return;
        }
        await loadGroups();
        renderGroupDetail(activeGroupId);
        showToast('Einladung gesendet');
      });

      document.getElementById('deleteGroupBtn').addEventListener('click', function () {
        if (!activeGroupId) return;
        openConfirm('Gruppe löschen?', 'Die Gruppe wird dauerhaft entfernt. Eure Einträge bleiben erhalten.', async function () {
          await sb.from('groups').delete().eq('id', activeGroupId).eq('owner_id', currentUser.id);
          activeGroupId = null;
          await loadGroups();
          switchTab('groups');
          showToast('Gruppe gelöscht');
        });
      });

      function calcMemberTripStats(mRow, mEntries) {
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
          var totalIn = planned + reloads;
          var hasFinal = mRow && mRow.final_cash_out !== null && mRow.final_cash_out !== undefined;
          var finalOut = hasFinal ? Number(mRow.final_cash_out) : 0;
          return { mode: mode, planned: planned, totalIn: totalIn, totalOut: finalOut, net: hasFinal ? (finalOut - totalIn) : (0 - reloads), overBudget: reloads, isOver: reloads > 0 };
        }
        var totalInBC = buyIn + reloads;
        var overBC = planned > 0 ? Math.max(0, totalInBC - planned) : reloads;
        return { mode: mode, planned: planned, totalIn: totalInBC, totalOut: cashOut, net: cashOut - totalInBC, overBudget: overBC, isOver: overBC > 0 };
      }

      function renderGroupMyTripControls(gid) {
        var box = document.getElementById('groupMyTripControls');
        if (!box || !currentUser) return;
        var mRow = (groupMemberRowsMap[gid] || []).find(function (m) { return m.user_id === currentUser.id; });
        if (!mRow) { box.innerHTML = ''; return; }
        var myEntries = entries.filter(function (x) { return x.groupId === gid; });
        var st = calcMemberTripStats(mRow, myEntries);
        var label = st.mode === 'trip_total' ? 'A · Gesamt' : (st.mode === 'sub_session' ? 'B · Besuche' : 'C · Spiele');
        var budgetBadge = st.isOver
          ? '<span class="rounded-full border border-rose-500/40 bg-rose-500/15 px-2.5 py-0.5 text-[10px] font-semibold text-rose-300">Over-Budget +' + formatEur(st.overBudget) + '</span>'
          : '<span class="rounded-full border border-zinc-800 bg-[#0a0a0c] px-2.5 py-0.5 text-[10px] text-zinc-400">Budget: ' + formatEur(st.planned) + '</span>';

        var btns = st.mode === 'trip_total'
          ? '<button type="button" data-ga="reload" class="group-action-btn rounded-xl border border-amber-500/40 bg-amber-500/15 px-3 py-1.5 text-[11px] font-semibold text-amber-300 hover:bg-amber-500/25">+ Top-up</button>' +
            '<button type="button" data-ga="final_cash_out" class="group-action-btn rounded-xl border border-emerald-500 bg-emerald-500 px-3 py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400">Cashout</button>'
          : '<button type="button" data-ga="' + st.mode + '" class="group-action-btn rounded-xl border border-emerald-500 bg-emerald-500 px-3.5 py-1.5 text-[11px] font-semibold text-zinc-950 hover:bg-emerald-400">' + (st.mode === 'sub_session' ? '+ Besuch' : '+ Spiel') + '</button>';

        box.innerHTML =
          '<div class="flex flex-wrap items-center gap-2">' +
            '<span class="rounded-full border border-zinc-700 bg-[#0a0a0c] px-2.5 py-0.5 text-[10px] font-medium text-zinc-200">' + label + '</span>' +
            budgetBadge +
          '</div>' +
          '<div class="flex items-center gap-2">' +
            btns +
            '<button type="button" id="openGroupModeModalBtn" title="Modus & Budget ändern" class="rounded-xl border border-zinc-800 bg-[#0a0a0c] px-2.5 py-1.5 text-[11px] text-zinc-400 hover:text-zinc-100">⚙</button>' +
          '</div>';
      }

      // Klicks in der A/B/C-Leiste (Reload / Restgeld / Besuch / Spiel / Einstellungen)
      var groupModeModal = document.getElementById('groupModeModal');
      var gmModeInput = document.getElementById('gmModeInput');
      var gmPlannedBudgetInput = document.getElementById('gmPlannedBudgetInput');

      function syncGmModeBtns(mode) {
        gmModeInput.value = mode;
        document.querySelectorAll('.gm-mode-btn').forEach(function (b) {
          b.classList.toggle('active-emerald', b.getAttribute('data-gm-mode') === mode);
        });
      }

      document.getElementById('groupMyTripControls').addEventListener('click', function (e) {
        if (!activeGroupId || !currentUser) return;
        if (e.target.closest('#openGroupModeModalBtn')) {
          var mRow = (groupMemberRowsMap[activeGroupId] || []).find(function (m) { return m.user_id === currentUser.id; });
          syncGmModeBtns((mRow && mRow.tracking_mode) || 'trip_total');
          gmPlannedBudgetInput.value = mRow ? String(mRow.planned_budget || 0) : '';
          groupModeModal.classList.remove('hidden');
          groupModeModal.classList.add('flex');
          return;
        }
        var actBtn = e.target.closest('.group-action-btn');
        if (actBtn) {
          activeGroupEntryAction = actBtn.getAttribute('data-ga') || 'game_entry';
          var g = userGroups.find(function (x) { return x.id === activeGroupId; });
          var titles = {
            reload: 'Top-up / Over-Budget',
            final_cash_out: 'Cashout am Ende',
            sub_session: 'Neuer Besuch',
            game_entry: 'Neues Spiel'
          };
          document.getElementById('groupEntryModalTitle').textContent =
            (titles[activeGroupEntryAction] || 'Eintrag') + ' · ' + (g ? g.name : 'Trip');

          var isSingle = activeGroupEntryAction === 'reload' || activeGroupEntryAction === 'final_cash_out';
          var stdFields = document.getElementById('geStandardFields');
          var singleWrap = document.getElementById('geSingleAmountWrap');
          var singleLabel = document.getElementById('geSingleAmountLabel');
          var singleInput = document.getElementById('geSingleAmount');

          stdFields.classList.toggle('hidden', isSingle);
          singleWrap.classList.toggle('hidden', !isSingle);

          if (isSingle) {
          singleLabel.textContent = activeGroupEntryAction === 'reload'
              ? 'Top-up betrag eingeben:'
              : 'Finaler betrag eingeben:';
                 singleInput.min = activeGroupEntryAction === 'reload' ? '0.01' : '0';
                 singleInput.value = '';
          if (activeGroupEntryAction === 'final_cash_out') {
           var mRowNow = (groupMemberRowsMap[activeGroupId] || []).find(function (m) {
                return m.user_id === currentUser.id;
          });
          if (mRowNow && mRowNow.final_cash_out !== null && mRowNow.final_cash_out !== undefined) {
          singleInput.value = String(mRowNow.final_cash_out);
    }
  }
} else {
            document.getElementById('geAmount').value = '';
            document.getElementById('geResult').value = '';
            document.getElementById('geLocation').value = primaryLocations[0] || locations[0] || '';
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
      });
      document.getElementById('groupModeForm').addEventListener('submit', async function (e) {
        e.preventDefault();
        if (!activeGroupId || !currentUser) return;
        var upd = await sb.from('group_members').update({
          tracking_mode: gmModeInput.value || 'trip_total',
          planned_budget: roundCents(parseFloat(gmPlannedBudgetInput.value) || 0)
        }).eq('group_id', activeGroupId).eq('user_id', currentUser.id);
        if (upd.error) { showToast('Fehler: ' + upd.error.message); return; }
        groupModeModal.classList.add('hidden');
        groupModeModal.classList.remove('flex');
        await loadGroups();
        renderGroupDetail(activeGroupId);
        showToast('Modus & Budget gespeichert');
      });

      // Gruppen-Verlauf rendern
      function renderGroupEntries(gid) {
        var listEl = document.getElementById('groupEntriesList');
        if (!listEl) return;
        var uid = currentUser ? currentUser.id : '';
        var list = entries.concat(friendEntries)
          .filter(function (x) { return x.groupId === gid; })
          .sort(function (a, b) { return new Date(b.timestamp) - new Date(a.timestamp); });

        if (!list.length) {
          listEl.innerHTML = '<div class="rounded-xl border border-zinc-800 bg-[#0a0a0c] p-4 text-center text-xs text-zinc-500"> Noch keine Einträge vorhanden</strong>.</div>';
          return;
        }

        listEl.innerHTML = list.map(function (x) {
          var isMe = x.userId === uid;
          var name = isMe
            ? ((myProfile && myProfile.display_name) || 'Du')
            : ((friendProfilesMap[x.userId] && friendProfilesMap[x.userId].display_name) || 'Mitglied');
          var resPart = (x.result !== null && x.result !== undefined)
            ? ' · <span class="text-amber-400">Aus: ' + formatEur(x.result) + '</span>'
            : '';
          return '<div class="flex items-center justify-between gap-2 rounded-xl border border-zinc-800 bg-[#0a0a0c] px-3.5 py-2.5 text-xs">' +
            '<div class="min-w-0 truncate">' +
              '<span class="font-semibold text-zinc-100">' + escapeHtml(name) + '</span> · ' +
              '<span class="text-zinc-300">' + escapeHtml(x.location) + '</span>' +
              (x.note ? ' · <span class="text-zinc-400">' + escapeHtml(x.note) + '</span>' : '') +
              ' <span class="text-[10px] text-zinc-500">' + formatDateTime(x.timestamp) + '</span>' +
            '</div>' +
            '<span class="shrink-0 tabular-nums text-sky-400">-' + formatEur(x.amount) + resPart + '</span>' +
          '</div>';
        }).join('');
      }

      // Quick Entry Modal in Gruppe
      var groupEntryModal = document.getElementById('groupEntryModal');
      var groupEntryForm = document.getElementById('groupEntryForm');
      var openGroupEntryBtn = document.getElementById('openGroupEntryBtn');
      if (openGroupEntryBtn) {
        openGroupEntryBtn.addEventListener('click', function () {
          if (!activeGroupId) return;
          var g = userGroups.find(function (x) { return x.id === activeGroupId; });
          document.getElementById('groupEntryModalTitle').textContent = 'Eintrag · ' + (g ? g.name : 'Gruppe');
          document.getElementById('geAmount').value = '';
          document.getElementById('geResult').value = '';
          document.getElementById('geLocation').value = primaryLocations[0] || locations[0] || '';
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
      groupEntryForm.addEventListener('submit', async function (e) {
        e.preventDefault();
        if (!currentUser || !activeGroupId) return;

        // Modus A: Restgeld speichern (überschreibbar)
        if (activeGroupEntryAction === 'final_cash_out') {
          var finalVal = parseFloat(document.getElementById('geSingleAmount').value);
          if (isNaN(finalVal) || finalVal < 0) { showToast('Bitte gültige Bilanz eingeben'); return; }
          var upd = await sb.from('group_members').update({
            final_cash_out: roundCents(finalVal)
          }).eq('group_id', activeGroupId).eq('user_id', currentUser.id);
          if (upd.error) { showToast('Fehler: ' + upd.error.message); return; }
          groupEntryModal.classList.add('hidden');
          groupEntryModal.classList.remove('flex');
          await loadGroups();
          renderGroupDetail(activeGroupId);
          showToast('Cashout gespeichert');
          return;
        }

        // Modus A: Reload (nur ein Betragsfeld, result: null, is_over_budget: true)
        if (activeGroupEntryAction === 'reload') {
          var reloadAmt = parseFloat(document.getElementById('geSingleAmount').value);
          if (isNaN(reloadAmt) || reloadAmt <= 0) { showToast('Bitte Betrag eingeben'); return; }
          var pNameReload = (myProfile && myProfile.display_name) || players[0] || 'Ich';
          var rRes = await sb.from('entries').insert({
            user_id: currentUser.id,
            player_name: pNameReload,
            type: 'deposit',
            amount: roundCents(reloadAmt),
            location_name: 'Reload',
            note: 'Top-up (Over-Budget)',
            result: null,
            group_id: activeGroupId,
            entry_type: 'reload',
            is_over_budget: true,
            timestamp: new Date().toISOString()
          }).select().single();
          if (rRes.error) { showToast('Fehler: ' + rRes.error.message); return; }

          entries.unshift({
            id: rRes.data.id,
            userId: rRes.data.user_id,
            player: rRes.data.player_name,
            type: rRes.data.type,
            amount: Number(rRes.data.amount),
            location: rRes.data.location_name,
            note: rRes.data.note || '',
            result: null,
            splitGroupId: rRes.data.split_group_id || null,
            groupId: rRes.data.group_id || null,
            entryType: 'reload',
            isOverBudget: true,
            timestamp: rRes.data.timestamp
          });

          groupEntryModal.classList.add('hidden');
          groupEntryModal.classList.remove('flex');
          renderGroupDetail(activeGroupId);
          showToast('Top-up gespeichert');
          return;
        }

        // Standard-Eintrag (Modus B/C: Besuch oder Spiel)
        var amount = parseFloat(document.getElementById('geAmount').value);
        if (isNaN(amount) || amount <= 0) { showToast('Bitte Betrag eingeben'); return; }
        var rawRes = document.getElementById('geResult').value.trim();
        var result = rawRes !== '' ? parseFloat(rawRes) : null;
        var loc = (document.getElementById('geLocation').value || '').trim() || 'Gruppe';
        var note = (document.getElementById('geNote').value || '').trim();
        var pName = (myProfile && myProfile.display_name) || players[0] || 'Ich';
        var isOver = false;

        var mRow = (groupMemberRowsMap[activeGroupId] || []).find(function (m) { return m.user_id === currentUser.id; });
        if (mRow && Number(mRow.planned_budget) > 0) {
          var prevSum = entries
            .filter(function (x) { return x.groupId === activeGroupId; })
            .reduce(function (a, x) { return a + (Number(x.amount) || 0); }, 0);
          if (prevSum + amount > Number(mRow.planned_budget)) isOver = true;
        }

        var res = await sb.from('entries').insert({
          user_id: currentUser.id,
          player_name: pName,
          type: 'deposit',
          amount: roundCents(amount),
          location_name: loc,
          note: note,
          result: result !== null ? roundCents(result) : null,
          group_id: activeGroupId,
          entry_type: activeGroupEntryAction || 'game_entry',
          is_over_budget: isOver,
          timestamp: new Date().toISOString()
        }).select().single();
        if (res.error) { showToast('Fehler: ' + res.error.message); return; }

        entries.unshift({
          id: res.data.id,
          userId: res.data.user_id,
          player: res.data.player_name,
          type: res.data.type,
          amount: Number(res.data.amount),
          location: res.data.location_name,
          note: res.data.note || '',
          result: res.data.result !== null ? Number(res.data.result) : null,
          splitGroupId: res.data.split_group_id || null,
          groupId: res.data.group_id || null,
          entryType: res.data.entry_type || 'game_entry',
          isOverBudget: Boolean(res.data.is_over_budget),
          timestamp: res.data.timestamp
        });

        groupEntryModal.classList.add('hidden');
        groupEntryModal.classList.remove('flex');
        renderGroupDetail(activeGroupId);
        showToast(isOver ? 'Gespeichert (Over-Budget)' : 'Gespeichert (Gruppe & privat)');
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
        var hasAnyRes = mEntries.some(function (x) { return x.result !== null && x.result !== undefined; });
        return { ready: mEntries.length === 0 || hasAnyRes, cashOut: sumRes, mode: mode };
      }

      function openEndTripModal(gid) {
        if (!endTripModal || !currentUser) return;
        var g = userGroups.find(function (x) { return x.id === gid; });
        if (!g) return;

        var memberRows = groupMemberRowsMap[gid] || [];
        var allGroupEntries = entries.concat(friendEntries).filter(function (x) {
          return x.groupId === gid && x.entryType !== 'trip_summary';
        });

        document.getElementById('endTripTitle').textContent = 'Trip beenden · ' + g.name;

        var missingCount = 0;
        endTripMembersList.innerHTML = memberRows.map(function (m) {
          var isMe = m.user_id === currentUser.id;
          var prof = isMe ? (myProfile || { display_name: 'Du' }) : (friendProfilesMap[m.user_id] || { display_name: 'Mitglied' });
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
          if (activeGroupId) openEndTripModal(activeGroupId);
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
          if (!currentUser || !activeGroupId) return;
          var g = userGroups.find(function (x) { return x.id === activeGroupId; });
          if (!g) return;

          var myInput = endTripMembersList.querySelector('.end-trip-cashout[data-end-user="' + currentUser.id + '"]');
          if (myInput && myInput.getAttribute('data-end-mode') === 'trip_total') {
            var val = parseFloat(myInput.value);
            if (isNaN(val) || val < 0) { showToast('Bitte den finalen Cashout eintragen'); return; }
            var updRes = await sb.from('group_members')
              .update({ final_cash_out: roundCents(val) })
              .eq('group_id', activeGroupId)
              .eq('user_id', currentUser.id);
            if (updRes.error) { showToast('Fehler: ' + updRes.error.message); return; }
          }

          await loadGroups();
          var memberRows = groupMemberRowsMap[activeGroupId] || [];
          var allGroupEntries = entries.concat(friendEntries).filter(function (x) {
            return x.groupId === activeGroupId && x.entryType !== 'trip_summary';
          });

          var allReady = memberRows.every(function (m) {
            var mEntries = allGroupEntries.filter(function (x) { return x.userId === m.user_id; });
            return getMemberTripCompletion(m, mEntries).ready;
          });
          if (!allReady) {
            openEndTripModal(activeGroupId);
            showToast('Noch nicht alle Bilanzen vollständig');
            return;
          }

          var closeRes = await sb.from('groups')
            .update({ status: 'closed' })
            .eq('id', activeGroupId)
            .eq('owner_id', currentUser.id);
          if (closeRes.error) { showToast('Fehler: ' + closeRes.error.message); return; }

          var myMember = memberRows.find(function (m) { return m.user_id === currentUser.id; });
          if (myMember) {
            var myEntries = allGroupEntries.filter(function (x) { return x.userId === currentUser.id; });
            var st = calcMemberTripStats(myMember, myEntries);
            var myName = (myProfile && myProfile.display_name) || 'Spieler';
            var modeLabel = st.mode === 'trip_total' ? 'Modus A' : (st.mode === 'sub_session' ? 'Modus B' : 'Modus C');
            await sb.from('entries').upsert({
              user_id: currentUser.id,
              player_name: myName,
              type: 'deposit',
              amount: roundCents(st.totalIn),
              location_name: g.name,
              note: 'Trip-Bilanz (' + modeLabel + ')',
              result: roundCents(st.totalOut),
              group_id: activeGroupId,
              entry_type: 'trip_summary',
              trip_summary_group_id: activeGroupId,
              timestamp: new Date().toISOString()
            }, { onConflict: 'user_id,trip_summary_group_id' });
          }

          endTripModal.classList.add('hidden');
          endTripModal.classList.remove('flex');
          await loadAllData();
          switchTab('group-detail');
          showToast('Trip beendet & in Verlauf übernommen');
        });
      }

      var LS_LANG = 'trackkit_lang_v1';
      var currentLang = safeReadLS(LS_LANG, 'de') === 'en' ? 'en' : 'de';

      var I18N = {
        de: {
          pref_title: 'Einstellungen',
          pref_subtitle: 'Darstellung, Konto & persönliche Präferenzen',
          pref_lang_title: 'Sprache',
          pref_lang_desc: 'Wähle die Sprache für die Benutzeroberfläche.',
          pref_currency_title: 'Währung',
          pref_currency_desc: 'Wähle das Währungssymbol für alle Beträge und Graphen.',
          pref_privacy_title: 'Privatsphäre-Modus',
          pref_privacy_desc: 'Beträge unkenntlich machen',
          nav_add: 'Eintragen',
          nav_feed: 'Verlauf',
          nav_overview: 'Übersicht',
          nav_friends: 'Freunde',
          nav_settings: 'Verwalten',
          mode_single: 'Einzel',
          mode_split: 'Split-Balance',
          save: 'Speichern',
          save_split: 'Split speichern',
          logout: 'Logout',
          map: {}
        },
        en: {
          pref_title: 'Settings',
          pref_subtitle: 'Appearance, account & personal preferences',
          pref_lang_title: 'Language',
          pref_lang_desc: 'Choose the display language for the interface.',
          pref_currency_title: 'Currency',
          pref_currency_desc: 'Choose the currency symbol for all amounts and charts.',
          pref_privacy_title: 'Privacy Mode',
          pref_privacy_desc: 'Blur all amounts (hover to reveal)',
          nav_add: 'Log Entry',
          nav_feed: 'History',
          nav_overview: 'Overview',
          nav_friends: 'Friends',
          nav_settings: 'Manage',
          mode_single: 'Single',
          mode_split: 'Split Balance',
          save: 'Save',
          save_split: 'Save Split',
          logout: 'Log out',
          map: {
            // Navigation & Auth
            'Eintragen': 'Log Entry',
            'Verlauf': 'History',
            'Übersicht': 'Overview',
            'Freunde': 'Friends',
            'Verwalten': 'Manage',
            'Einstellungen': 'Settings',
            'Anmelden': 'Sign in',
            'Registrieren': 'Sign up',
            'Konto erstellen': 'Create account',
            'Anzeigename': 'Display name',
            'Passwort': 'Password',
            'Dein privater Gambling-Tracker': 'Your private gambling tracker',

            // Eintragen (Einzel & Split)
            'Spieler': 'Player',
            'Noch keine Spieler angelegt.': 'No players added yet.',
            'Jetzt anlegen': 'Add now',
            'Buchungsart': 'Type',
            'Einzahlung': 'Deposit',
            'Betrag': 'Amount',
            'Anbieter': 'Provider',
            'Noch keine Anbieter angelegt.': 'No providers added yet.',
            'Mehr': 'More',
            'Weniger': 'Less',
            'Spiel': 'Game',
            'Ergebnis der Einzahlung': 'Payout / Result',
            'Spieler (mind. 2 wählen)': 'Players (select min. 2)',
            'Gesamtbetrag im Topf': 'Total pot amount',
            'Aufteilung': 'Split ratio',
            'Gleichmäßig teilen': 'Split equally',
            'Bitte oben mindestens 2 Spieler auswählen.': 'Please select at least 2 players above.',
            'Gesamt-Ergebnis (optional)': 'Total payout (optional)',

            // Filter & Verlauf
            'Alle Spieler': 'All players',
            'Alle Anbieter': 'All providers',
            'Alle': 'All time',
            'Dieser Monat': 'This month',
            'Heute': 'Today',
            'Löschen': 'Delete',
            'Abbrechen': 'Cancel',
            'Schließen': 'Close',

            // Übersicht & Stats
            'Gesamt Einzahlungen': 'Total Deposits',
            'Erfasste Auszahlungen': 'Recorded Payouts',
            'Summe der Auszahlungen': 'Sum of payouts',
            'Netto Profit / Verlust': 'Net Profit / Loss',
            'Basis (Einzahlungen mit Ergebnis)': 'Basis (deposits with payout)',
            'Netto-Verlauf': 'Net Trend',
            'Kumuliert aus Einzahlungen mit Ergebnis': 'Cumulative from deposits with payout',
            'Rangliste': 'Leaderboard',
            'Tippen für Details': 'Tap for details',
            'Anzahl Einträge': 'Entries',
            'Ø Einzahlung': 'Avg. Deposit',
            'Nach Anbieter': 'By Provider',
            'Letzte Aktivitäten': 'Recent Activity',
            'Statistik': 'Stats',

            // Freunde
            'Gesamt-Statistiken über alle Freunde': 'Combined stats across all confirmed friends',
            'Gesamt Einzahlungen (Freunde)': 'Total Deposits (Friends)',
            'Erfasste Auszahlungen (Freunde)': 'Recorded Payouts (Friends)',
            'Netto Profit / Verlust (Alle Freunde)': 'Net Profit / Loss (All Friends)',
            'Netto-Verlauf (Alle Freunde)': 'Net Trend (All Friends)',
            'Freunde & Rangliste': 'Friends & Leaderboard',
            'Tippen für komplette Stats, Anbieter & Aktivitäten': 'Tap for full stats, providers & activity',
            'Freunde hinzufügen': 'Add Friends',
            'Dein persönlicher Code & offene Freundschaftsanfragen': 'Your personal code & pending friend requests',
            'Dein Freundes-Code': 'Your Friend Code',
            'Teile diesen Code, damit Freunde dich anfragen können.': 'Share this code so friends can send you a request.',
            'Kopieren': 'Copy',
            'Freund hinzufügen': 'Add Friend',
            'Freundschaften müssen vom Empfänger bestätigt werden.': 'Friend requests must be accepted by the recipient.',
            'Anfragen': 'Send Request',
            'Annehmen': 'Accept',
            'Ablehnen': 'Decline',
            'Zurückziehen': 'Cancel',

            // Verwalten
            'Spieler verwalten': 'Manage Players',
            'Füge neue Freunde hinzu oder entferne Namen.': 'Add new friends or remove names.',
            'Hinzufügen': 'Add',
            'Entfernen': 'Remove',
            'Anbieter verwalten': 'Manage Providers',
            'Markiere bis zu 3 Anbieter als Standard – sie erscheinen zentriert direkt beim Eintragen.': 'Pin up to 3 providers as default – they appear centered when logging.',
            '★ Standard': '★ Default',
            '☆ Als Standard': '☆ Set Default',
            'Spiele (Autocomplete)': 'Games (Autocomplete)',
            'Basis-Liste für die Vorschläge unter „Spiel“. Bereits eingetragene Spiele aus dem Verlauf werden automatisch ergänzt.': 'Base list for suggestions under "Game". Games from history are added automatically.',
            'Backup & Daten zurücksetzen': 'Backup & Reset Data',
            'Deine Daten liegen sicher in deinem privaten Cloud-Account (Supabase).': 'Your data is safely stored in your private cloud account (Supabase).',
            'Backup exportieren (JSON)': 'Export Backup (JSON)',
            'Backup importieren': 'Import Backup',
            'Alle Daten zurücksetzen': 'Reset All Data'
          }
        }
      };

      var REVERSE_MAP = {};
      Object.keys(I18N.en.map).forEach(function (deText) {
        REVERSE_MAP[I18N.en.map[deText]] = deText;
      });

      var PLACEHOLDER_MAP = {
        'z.B. Luis': 'e.g. Luis',
        'name@beispiel.de': 'name@example.com',
        'Mind. 6 Zeichen': 'Min. 6 characters',
        'Neuer Anbieter (z.B. bwin, Spielbank)…': 'New provider (e.g. Bet365, Casino)…',
        'z.B. Blackjack, Book of Ra, Slots…': 'e.g. Blackjack, Book of Ra, Slots…',
        'z.B. 50': 'e.g. 50',
        'z.B. Blackjack, Book of Ra…': 'e.g. Blackjack, Book of Ra…',
        'z.B. TRK-7X9K2M': 'e.g. TRK-7X9K2M',
        'Neuer Spielername…': 'New player name…',
        'z.B. Gates of Olympus…': 'e.g. Gates of Olympus…'
      };

      var REVERSE_PLACEHOLDER_MAP = {};
      Object.keys(PLACEHOLDER_MAP).forEach(function (deText) {
        REVERSE_PLACEHOLDER_MAP[PLACEHOLDER_MAP[deText]] = deText;
      });

      function t(key) {
        return (I18N[currentLang] && I18N[currentLang][key]) || (I18N.de && I18N.de[key]) || key;
      }

      function translateStaticTexts() {
        var dict = currentLang === 'en' ? I18N.en.map : REVERSE_MAP;
        var selector = 'h1, h2, h3, h4, p, label, button, span, option';
        document.querySelectorAll(selector).forEach(function (el) {
          if (el.children.length > 0) return;
          var txt = el.textContent.trim();
          if (dict[txt]) {
            el.textContent = dict[txt];
          }
        });

        var pDict = currentLang === 'en' ? PLACEHOLDER_MAP : REVERSE_PLACEHOLDER_MAP;
        document.querySelectorAll('input[placeholder]').forEach(function (inp) {
          var ph = inp.getAttribute('placeholder');
          if (pDict[ph]) {
            inp.setAttribute('placeholder', pDict[ph]);
          }
        });
      }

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
        currentLang = lang === 'en' ? 'en' : 'de';
        try { localStorage.setItem(LS_LANG, JSON.stringify(currentLang)); } catch (e) {}
        applyLanguage();
        if (typeof renderFeed === 'function' && activeTab === 'feed') renderFeed();
        if (typeof renderOverview === 'function' && activeTab === 'overview') renderOverview();
        if (typeof renderFriendsTab === 'function' && (activeTab === 'friends' || activeTab === 'friends-manage')) renderFriendsTab();
        if (typeof renderSettings === 'function' && activeTab === 'settings') renderSettings();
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
          currentCurrency = btn.getAttribute('data-currency-btn');
          try { localStorage.setItem(LS_CURRENCY, JSON.stringify(currentCurrency)); } catch (e) {}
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
