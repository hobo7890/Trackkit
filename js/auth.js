// Anmeldung, Registrierung, Abmeldung und Profil

import { sb, hasStoredSession, clearStoredSession, setRemember } from './supabase.js';
import { showToast } from './utils.js';

// Sofort beim Laden lesen: Supabase räumt den Teil hinter dem # danach selbst weg
const startHash = new URLSearchParams(window.location.hash.slice(1));
const RECOVERY_KEY = 'trackkit_recovery';

function cleanUrl() {
  window.history.replaceState({}, document.title, window.location.pathname + window.location.search);
}

// Übersetzt die englischen Meldungen von Supabase
function germanError(err, fallback) {
  var code = (err && err.code) || '';
  var msg = ((err && err.message) || '').toLowerCase();
  if ((err && err.status === 429) || msg.includes('rate limit') || msg.includes('security purposes')) return 'Zu viele Versuche. Bitte warte etwas und probier es später noch einmal.';
  if (code === 'email_address_invalid' || msg.includes('validate email') || (msg.includes('email address') && msg.includes('invalid'))) return 'Diese E-Mail-Adresse ist ungültig.';
  if (code === 'email_address_not_authorized' || msg.includes('not authorized')) return 'An diese Adresse kann gerade keine Mail verschickt werden.';
  if (code === 'same_password' || msg.includes('different from the old')) return 'Das neue Passwort muss sich vom alten unterscheiden.';
  if (code === 'weak_password' || msg.includes('at least')) return 'Das Passwort ist zu kurz oder zu schwach.';
  if (code === 'session_not_found' || msg.includes('session')) return 'Der Link ist abgelaufen. Bitte fordere einen neuen an.';
  if (msg.includes('fetch')) return 'Keine Verbindung. Bitte prüfe das Internet.';
  return fallback;
}

export async function ensureProfile(user, fallbackName) {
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

// app.js ruft das einmal auf und sagt, was nach An- und Abmeldung passieren soll
export function initAuth({ getUser, onSignedIn, onSignedOut }) {
  const authTabLogin = document.getElementById('authTabLogin');
  const authTabRegister = document.getElementById('authTabRegister');
  const authNameWrap = document.getElementById('authNameWrap');
  const authNameInput = document.getElementById('authName');
  const authEmailInput = document.getElementById('authEmail');
  const authPasswordInput = document.getElementById('authPassword');
  const authError = document.getElementById('authError');
  const authSuccess = document.getElementById('authSuccess');
  const authSubmitBtn = document.getElementById('authSubmitBtn');
  const authForm = document.getElementById('authForm');
  const authScreen = document.getElementById('authScreen');
  const appShell = document.getElementById('appShell');
  let authMode = 'login';
  const authTabs = document.getElementById('authTabs');
  const authPasswordWrap = document.getElementById('authPasswordWrap');
  const backToLoginBtn = document.getElementById('backToLoginBtn');
  const newPasswordForm = document.getElementById('newPasswordForm');
  const newPasswordInput = document.getElementById('newPassword');
  const newPasswordRepeat = document.getElementById('newPasswordRepeat');
  const newPasswordError = document.getElementById('newPasswordError');
  const newPasswordBtn = document.getElementById('newPasswordBtn');

  // Solange true, geht es nicht in die App, sondern erst zum neuen Passwort
  let recovery = startHash.get('type') === 'recovery' || sessionStorage.getItem(RECOVERY_KEY) === '1';

  // Augen-Symbol: Passwort anzeigen oder verstecken
  const eyeButtons = document.querySelectorAll('[data-toggle-password]');
  function setPasswordVisible(btn, visible) {
    document.getElementById(btn.getAttribute('data-toggle-password')).type = visible ? 'text' : 'password';
    btn.setAttribute('aria-pressed', String(visible));
    btn.setAttribute('aria-label', visible ? 'Passwort verbergen' : 'Passwort anzeigen');
    btn.querySelector('.eye-slash').classList.toggle('hidden', !visible);
  }
  function hidePasswords() {
    eyeButtons.forEach(function (btn) { setPasswordVisible(btn, false); });
  }
  eyeButtons.forEach(function (btn) {
    // Der Fokus bleibt im Feld, damit die Handy-Tastatur nicht zuklappt
    btn.addEventListener('pointerdown', function (e) { e.preventDefault(); });
    btn.addEventListener('click', function () {
      setPasswordVisible(btn, btn.getAttribute('aria-pressed') !== 'true');
    });
  });

  const bootScreen = document.getElementById('bootScreen');

  function showLogin() {
    bootScreen.classList.add('hidden');
    appShell.classList.add('hidden');
    authScreen.classList.remove('hidden');
  }

  // Angemeldet, aber gerade kein Netz: nicht zum Login, sondern warten
  function showOffline() {
    document.getElementById('bootText').textContent = 'Keine Verbindung. Du bleibst angemeldet.';
    document.getElementById('bootRetryBtn').classList.remove('hidden');
  }
  document.getElementById('bootRetryBtn').addEventListener('click', function () { window.location.reload(); });

  function submitLabel() {
    return authMode === 'register' ? 'Konto erstellen' : (authMode === 'reset' ? 'Link senden' : 'Anmelden');
  }

  function showError(text) {
    authError.textContent = text;
    authError.classList.remove('hidden');
  }

  function showNewPasswordForm(show) {
    newPasswordForm.classList.toggle('hidden', !show);
    authForm.classList.toggle('hidden', show);
    authTabs.classList.toggle('hidden', show);
    if (show) showLogin();
  }

  function startRecovery() {
    recovery = true;
    sessionStorage.setItem(RECOVERY_KEY, '1');
    showNewPasswordForm(true);
  }

  function endRecovery() {
    recovery = false;
    sessionStorage.removeItem(RECOVERY_KEY);
    newPasswordForm.reset();
    hidePasswords();
    newPasswordError.classList.add('hidden');
    showNewPasswordForm(false);
    cleanUrl();
  }

  function setAuthMode(mode) {
    authMode = mode;
    hidePasswords();
    var isReg = mode === 'register';
    authTabLogin.classList.toggle('active-emerald', !isReg);
    authTabRegister.classList.toggle('active-emerald', isReg);
    authNameWrap.classList.toggle('hidden', !isReg);
    authNameInput.required = isReg;
    authSubmitBtn.textContent = submitLabel();
    var isReset = mode === 'reset';
    authTabs.classList.toggle('hidden', isReset);
    authPasswordWrap.classList.toggle('hidden', isReset);
    backToLoginBtn.classList.toggle('hidden', !isReset);
    document.getElementById('forgotPasswordBtn').classList.toggle('hidden', mode !== 'login');
    document.getElementById('rememberWrap').classList.toggle('hidden', mode !== 'login');
    authError.classList.add('hidden');
    authSuccess.classList.add('hidden');
  }
  authTabLogin.addEventListener('click', function () { setAuthMode('login'); });
  authTabRegister.addEventListener('click', function () { setAuthMode('register'); });

  // Die E-Mail bleibt beim Umschalten im Feld stehen
  document.getElementById('forgotPasswordBtn').addEventListener('click', function () { setAuthMode('reset'); authEmailInput.focus(); });
  backToLoginBtn.addEventListener('click', function () { setAuthMode('login'); });

  async function requestReset(email) {
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { showError('Bitte gib eine gültige E-Mail-Adresse ein.'); return; }
    authSubmitBtn.disabled = true;
    authSubmitBtn.textContent = 'Bitte warten…';
    try {
      var res = await sb.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname });
      if (res.error) throw res.error;
      authSuccess.textContent = 'Falls ein Konto mit dieser E-Mail existiert, haben wir dir einen Link zum Zurücksetzen geschickt – bitte auch den Spam-Ordner prüfen.';
      authSuccess.classList.remove('hidden');
    } catch (err) {
      console.error(err);
      showError(germanError(err, 'Der Link konnte nicht verschickt werden.'));
    } finally {
      authSubmitBtn.disabled = false;
      authSubmitBtn.textContent = submitLabel();
    }
  }

  newPasswordForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    newPasswordError.classList.add('hidden');
    function fail(text) { newPasswordError.textContent = text; newPasswordError.classList.remove('hidden'); }
    var pw = newPasswordInput.value || '';
    if (pw.length < 6) return fail('Das Passwort muss mindestens 6 Zeichen haben.');
    if (pw !== newPasswordRepeat.value) return fail('Die Passwörter stimmen nicht überein.');
    newPasswordBtn.disabled = true;
    try {
      var res = await sb.auth.updateUser({ password: pw });
      if (res.error) throw res.error;
      endRecovery();
      showToast('Passwort geändert');
      await onSignedIn(res.data.user);
    } catch (err) {
      console.error(err);
      fail(germanError(err, 'Das Passwort konnte nicht gespeichert werden.'));
    } finally {
      newPasswordBtn.disabled = false;
    }
  });

  document.getElementById('cancelRecoveryBtn').addEventListener('click', async function () {
    await sb.auth.signOut({ scope: 'local' });
    endRecovery();
    setAuthMode('login');
  });

  authForm.addEventListener('submit', async function (e) {
    e.preventDefault();
    authError.classList.add('hidden');
    authSuccess.classList.add('hidden');
    var email = (authEmailInput.value || '').trim();
    var password = authPasswordInput.value || '';
    var displayName = (authNameInput.value || '').trim();
    if (authMode === 'reset') { await requestReset(email); return; }
    if (!email || password.length < 6) {
      authError.textContent = 'Bitte gültige E-Mail und Passwort (mind. 6 Zeichen) eingeben.';
      authError.classList.remove('hidden');
      return;
    }
    if (authMode === 'register' && !displayName) {
      authError.textContent = 'Bitte gib einen Anzeigenamen ein.';
      authError.classList.remove('hidden');
      authNameInput.focus();
      return;
    }
    authSubmitBtn.disabled = true;
    authSubmitBtn.textContent = 'Bitte warten…';
    try {
      if (authMode === 'register') {
        setRemember(true);
        var redirectUrl = window.location.origin + window.location.pathname;
        var res = await sb.auth.signUp({
          email: email,
          password: password,
          options: {
            emailRedirectTo: redirectUrl,
            data: { display_name: displayName }
          }
        });
        if (res.error) throw res.error;
        if (res.data.session) {
          await ensureProfile(res.data.user, displayName);
          await onSignedIn(res.data.user);
        } else {
          setAuthMode('login');
          authSuccess.textContent = 'Konto erstellt! Bitte bestätige zuerst deine E-Mail-Adresse über den Link in deinem Postfach (auch Spam prüfen), bevor du dich anmeldest.';
          authSuccess.classList.remove('hidden');
          showToast('Konto erstellt – bitte E-Mail bestätigen');
        }
      } else {
        setRemember(document.getElementById('rememberMe').checked);
        var loginRes = await sb.auth.signInWithPassword({ email: email, password: password });
        if (loginRes.error) throw loginRes.error;
        await onSignedIn(loginRes.data.user);
      }
    } catch (err) {
      var msg = err && err.message ? err.message : 'Anmeldung fehlgeschlagen.';
      if (msg.toLowerCase().includes('email not confirmed')) {
        msg = 'Deine E-Mail-Adresse wurde noch nicht bestätigt. Bitte klicke zuerst auf den Link in deinem Postfach (auch Spam prüfen).';
      }
      authError.textContent = msg;
      authError.classList.remove('hidden');
    } finally {
      authSubmitBtn.disabled = false;
      authSubmitBtn.textContent = submitLabel();
    }
  });

  async function handleLogout() {
    // Nur dieses Gerät abmelden, die anderen bleiben angemeldet
    var res = await sb.auth.signOut({ scope: 'local' });
    if (res.error) {
      // Ohne Netz trotzdem abmelden
      clearStoredSession();
      window.location.reload();
      return;
    }
    onSignedOut();
    showLogin();
    authPasswordInput.value = '';
    hidePasswords();
    showToast('Abgemeldet');
  }
  document.getElementById('logoutBtnDesktop').addEventListener('click', handleLogout);
  document.getElementById('logoutBtnMobile').addEventListener('click', handleLogout);

  sb.auth.onAuthStateChange(async function (event, session) {
    const currentUser = getUser();
    if (event === 'PASSWORD_RECOVERY') { startRecovery(); return; }
    if (event === 'SIGNED_OUT' && recovery) endRecovery();
    if (recovery) return;
    // Meldungen aus anderen Tabs nur beachten, wenn sie zur Sitzung dieses Tabs passen
    if (session && session.user && hasStoredSession() && (!currentUser || currentUser.id !== session.user.id)) {
      await onSignedIn(session.user);
    } else if (event === 'SIGNED_OUT' && !hasStoredSession()) {
      onSignedOut();
      showLogin();
    }
  });

  function linkExpired() {
    showLogin();
    cleanUrl();
    setAuthMode('reset');
    showError('Der Link ist ungültig oder abgelaufen. Fordere hier einen neuen an.');
  }

  // Bereits angemeldet? Dann direkt in die App
  sb.auth.getSession().then(function (sess) {
    if (sess.error && hasStoredSession()) { showOffline(); return; }
    var user = sess.data && sess.data.session && sess.data.session.user;
    if (recovery) {
      if (user) { startRecovery(); return; }
      endRecovery();
      linkExpired();
      return;
    }
    var badLink = startHash.get('error_code') || startHash.get('error');
    if (user) {
      // Wer angemeldet ist, bleibt es auch bei einem alten Mail-Link
      if (badLink) { cleanUrl(); showToast('Der Link ist abgelaufen', true); }
      return onSignedIn(user);
    }
    if (badLink) { linkExpired(); return; }
    showLogin();
    if (sessionStorage.getItem('trackkit_account_deleted')) {
      sessionStorage.removeItem('trackkit_account_deleted');
      authSuccess.textContent = 'Dein Konto und deine Daten wurden gelöscht.';
      authSuccess.classList.remove('hidden');
    }
  });
}