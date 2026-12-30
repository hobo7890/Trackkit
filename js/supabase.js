// Verbindung zur Datenbank

var SUPABASE_URL = 'https://jboyyffvjfnmydhtnnmr.supabase.co';
var SUPABASE_KEY = 'sb_publishable_RhElKjca_0ZYL-uErHxz0Q_T1AdT4gw';

// Unter diesem Namen legt Supabase die Sitzung ab (nie das Passwort)
var SESSION_KEY = 'sb-jboyyffvjfnmydhtnnmr-auth-token';
var remember = true;

// "Angemeldet bleiben" an: localStorage. Aus: sessionStorage, weg beim Schließen des Tabs
var sessionStore = {
  getItem: function (key) {
    return window.sessionStorage.getItem(key) || window.localStorage.getItem(key);
  },
  setItem: function (key, value) {
    // Eine bestehende Sitzung bleibt beim Erneuern dort, wo sie ist
    var target = window.sessionStorage.getItem(key) ? window.sessionStorage
      : (window.localStorage.getItem(key) || remember ? window.localStorage : window.sessionStorage);
    target.setItem(key, value);
  },
  removeItem: function (key) {
    window.sessionStorage.removeItem(key);
    window.localStorage.removeItem(key);
  }
};

export function hasStoredSession() { return Boolean(sessionStore.getItem(SESSION_KEY)); }
export function clearStoredSession() { sessionStore.removeItem(SESSION_KEY); }
// Vor dem Anmelden aufrufen
export function setRemember(value) { remember = value; clearStoredSession(); }

export const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
  auth: { persistSession: true, autoRefreshToken: true, storage: sessionStore }
});
