// Sprache, Währung und Betragsformatierung

import { safeReadLS } from './utils.js';

var LS_LANG = 'trackkit_lang_v1';
export let currentLang = safeReadLS(LS_LANG, 'de') === 'en' ? 'en' : 'de';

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
      'Datum & Uhrzeit': 'Date & time',
      'Achtung: Freunde sehen gegenseitig den privaten Verlauf mit Beträgen, Anbieter, Notizen und Uhrzeit. Von Trips nur die Abschlussbilanz.': 'Note: Friends see each other’s private history with amounts, venue, notes and time. For trips only the final summary.',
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
      'So sehen dich Freunde und Trip-Mitglieder.': 'This is how friends and trip members see you.',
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
      'Gesamt-Ergebnis': 'Total payout (optional)',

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

var LS_CURRENCY = 'trackkit_currency_v1';
var CURRENCY_SYMBOLS = { EUR: '€', USD: '$', GBP: '£', CHF: 'CHF' };
export let currentCurrency = safeReadLS(LS_CURRENCY, 'EUR');
if (!CURRENCY_SYMBOLS[currentCurrency]) currentCurrency = 'EUR';

// Von außen können importierte Werte nur gelesen werden, deshalb diese zwei Funktionen
export function saveLanguage(lang) {
  currentLang = lang === 'en' ? 'en' : 'de';
  try { localStorage.setItem(LS_LANG, JSON.stringify(currentLang)); } catch (e) {}
}

export function saveCurrency(code) {
  currentCurrency = CURRENCY_SYMBOLS[code] ? code : 'EUR';
  try { localStorage.setItem(LS_CURRENCY, JSON.stringify(currentCurrency)); } catch (e) {}
}

export function t(key) {
  return (I18N[currentLang] && I18N[currentLang][key]) || (I18N.de && I18N.de[key]) || key;
}

export function translateStaticTexts() {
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

export function getCurrencySymbol() {
  return CURRENCY_SYMBOLS[currentCurrency] || '€';
}

export function formatEur(val) {
  var sym = getCurrencySymbol();
  var num = (Number(val) || 0).toLocaleString(currentLang === 'en' ? 'en-US' : 'de-DE', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
  return currentCurrency === 'USD' || currentCurrency === 'GBP'
    ? sym + num
    : num + ' ' + sym;
}

export function formatSignedEur(val) {
  var num = Number(val) || 0;
  var sign = num > 0 ? '+' : (num < 0 ? '-' : '');
  return sign + formatEur(Math.abs(num));
}

export function animateNumber(el, targetVal, signed) {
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
