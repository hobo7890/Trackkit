// Anmeldung, Registrierung, Abmeldung und Profil

import { sb } from './supabase.js';
import { showToast } from './utils.js';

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

  function setAuthMode(mode) {
    authMode = mode;
    var isReg = mode === 'register';
    authTabLogin.classList.toggle('active-emerald', !isReg);
    authTabRegister.classList.toggle('active-emerald', isReg);
    authNameWrap.classList.toggle('hidden', !isReg);
    authNameInput.required = isReg;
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
      authSubmitBtn.textContent = authMode === 'register' ? 'Konto erstellen' : 'Anmelden';
    }
  });

  async function handleLogout() {
    await sb.auth.signOut();
    onSignedOut();
    appShell.classList.add('hidden');
    authScreen.classList.remove('hidden');
    authPasswordInput.value = '';
    showToast('Abgemeldet');
  }
  document.getElementById('logoutBtnDesktop').addEventListener('click', handleLogout);
  document.getElementById('logoutBtnMobile').addEventListener('click', handleLogout);

  sb.auth.onAuthStateChange(async function (event, session) {
    const currentUser = getUser();
    if (session && session.user && (!currentUser || currentUser.id !== session.user.id)) {
      await onSignedIn(session.user);
    } else if (event === 'SIGNED_OUT') {
      onSignedOut();
      appShell.classList.add('hidden');
      authScreen.classList.remove('hidden');
    }
  });

  // Bereits angemeldet? Dann direkt in die App
  sb.auth.getSession().then(function (sess) {
    if (sess.data && sess.data.session && sess.data.session.user) return onSignedIn(sess.data.session.user);
  });
}