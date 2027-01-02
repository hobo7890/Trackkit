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

    // Auth & Fehler
    err_rate_limit: 'Zu viele Versuche. Bitte warte etwas und probier es später noch einmal.',
    err_invalid_email: 'Diese E-Mail-Adresse ist ungültig.',
    err_not_authorized: 'An diese Adresse kann gerade keine Mail verschickt werden.',
    err_same_password: 'Das neue Passwort muss sich vom alten unterscheiden.',
    err_weak_password: 'Das Passwort ist zu kurz oder zu schwach.',
    err_session_expired: 'Der Link ist abgelaufen. Bitte fordere einen neuen an.',
    err_no_connection: 'Keine Verbindung. Bitte prüfe das Internet.',
    err_send_failed: 'Der Link konnte nicht verschickt werden.',
    err_pw_min: 'Das Passwort muss mindestens 6 Zeichen haben.',
    err_pw_mismatch: 'Die Passwörter stimmen nicht überein.',
    err_pw_save_failed: 'Das Passwort konnte nicht gespeichert werden.',
    err_login_missing: 'Bitte gültige E-Mail und Passwort (mind. 6 Zeichen) eingeben.',
    err_name_missing: 'Bitte gib einen Anzeigenamen ein.',
    err_email_unconfirmed: 'Deine E-Mail-Adresse wurde noch nicht bestätigt. Bitte klicke zuerst auf den Link in deinem Postfach (auch Spam prüfen).',
    toast_pw_changed: 'Passwort geändert',
    toast_account_created_confirm: 'Konto erstellt – bitte E-Mail bestätigen',
    toast_logged_out: 'Abgemeldet',
    toast_link_expired: 'Der Link ist abgelaufen',
    toast_link_invalid_expired: 'Link ungültig oder abgelaufen',
    toast_joined_group: 'Gruppe beigetreten!',
    pwd_show: 'Passwort anzeigen',
    pwd_hide: 'Passwort verbergen',

    // Entry & Split
    bet_type_single: 'Einzelwette',
    bet_type_combo: 'Kombiwette',
    bet_win_prefix: 'Gewinn: ',
    bet_win_empty: 'Gewinn: –',
    bet_place: 'Wette Platzieren',
    entry_save: 'Eintrag Speichern',
    toast_need_stake: 'Bitte zuerst Einsatz eingeben',
    toast_loc_added: 'Anbieter hinzugefügt',
    toast_need_amount: 'Bitte einen Betrag eingeben',
    toast_need_odds: 'Bitte Quote angeben (mind. 1.01)',
    toast_need_result_zero: 'Endbetrag fehlt – bei Totalverlust bitte 0 eintragen',
    toast_date_future: 'Das Datum darf nicht in der Zukunft liegen',
    toast_save_error: 'Fehler beim Speichern',
    toast_saved: 'Gespeichert',
    toast_need_total: 'Bitte zuerst Gesamtbetrag eingeben',
    toast_over_total: 'Mehr als der Gesamtbetrag geht nicht',
    toast_need_players_loc: 'Bitte Spieler & Anbieter wählen',
    toast_need_total_amt: 'Bitte Gesamtbetrag eingeben',
    toast_need_own_player: 'Wähle auch einen eigenen Spieler',
    toast_shared_split_saved: 'Geteilter Split gespeichert',
    toast_split_saved: 'Split gespeichert',

    // Feed
    open_seat: 'Freier Platz',
    deleted_account: 'Gelöschter Account',
    friend: 'Freund',
    via_link: 'Per Link',
    view_trip: 'Trip ansehen',
    no_matches: 'Keine Treffer.',
    no_entries: 'Noch keine Einträge vorhanden.',
    payout_label: 'Auszahlung:',
    deposit_label: 'Einzahlung:',
    settle_bet: 'Wette auswerten',
    cashout: 'Cashout',
    bet_won: 'Wette gewonnen',
    bet_lost: 'Wette verloren',
    bet_open: 'Wette offen',
    shared_split: 'Freunde-Split',
    split: 'Split',
    confirm_del_shared_split_title: 'Geteilten Split löschen?',
    confirm_del_shared_split_desc: 'Er verschwindet bei ALLEN Beteiligten.',
    confirm_del_split_title: 'Split-Gruppe löschen?',
    confirm_del_split_desc: 'Alle Einträge dieser Split-Session werden entfernt.',
    confirm_del_entry_title: 'Eintrag löschen?',
    confirm_del_entry_desc: 'Dieser Eintrag wird dauerhaft entfernt.',
    toast_deleted: 'Gelöscht',
    toast_filters_reset: 'Filter zurückgesetzt',

    // Friends
    toast_no_code: 'Kein Code verfügbar',
    toast_code_copied: 'Code kopiert: ',
    toast_copy_blocked: 'Kopieren blockiert – bitte manuell markieren',
    toast_copy_failed: 'Kopieren nicht möglich',
    toast_code_not_found: 'Kein Account mit diesem Code gefunden',
    toast_self_add: 'Du kannst dich nicht selbst adden',
    toast_already_friends: 'Bereits befreundet',
    toast_request_exists: 'Anfrage existiert bereits',
    toast_request_sent: 'Anfrage an ',
    toast_request_failed: 'Anfrage fehlgeschlagen',
    toast_save_failed: 'Konnte nicht gespeichert werden',
    eye_show: 'Einblenden: ',
    eye_hide: 'Ausblenden: ',
    hidden_friends_prefix: 'Ausgeblendete Freunde (',
    last_active_none: 'noch keine Aktivität',
    last_active_today: 'heute',
    last_active_yesterday: 'gestern',
    last_active_days_prefix: 'vor ',
    last_active_days_suffix: ' Tagen',
    req_incoming: 'Eingehend',
    req_pending: 'Ausstehend',
    toast_friend_accepted: 'Freundschaft angenommen',
    toast_request_declined: 'Anfrage abgelehnt',
    toast_request_canceled: 'Anfrage zurückgezogen',
    confirm_remove_friend_title: 'Freund entfernen?',
    confirm_remove_friend_desc_suffix: ' wird aus deiner Freundesliste entfernt.',
    toast_friend_removed: 'Freund entfernt',
    you: 'Du',

    // Chart & Record & Stats
    chart_no_results: 'Noch keine Einträge mit Ergebnis.',
    record_empty_list: 'Noch keine Gewinne eingetragen',
    record_need_stake: 'Bitte den Einsatz eingeben',
    record_result_gt_stake: 'Die Auszahlung muss höher als der Einsatz sein',
    record_not_saved: 'Rekord nicht gespeichert',
    record_saved: 'Rekord gespeichert',
    stats_no_players: 'Noch keine Spieler-Statistiken vorhanden.',
    stats_no_data: 'Keine Daten',
    stats_no_entries: 'Keine Einträge',
    stats_out_short: 'Aus: ',
    stats_in_short: 'Ein: ',

    // Settings
    settings_no_players: 'Noch keine Spieler angelegt.',
    settings_no_locations: 'Noch keine Anbieter angelegt.',
    settings_primary_on: '★ Standard',
    settings_primary_off: '☆ Als Standard',
    settings_need_name: 'Bitte gib einen Anzeigenamen ein',
    settings_name_error: 'Name konnte nicht gespeichert werden. Bitte versuch es erneut.',
    settings_name_partial: 'Name nur teilweise gespeichert. Bitte nochmal speichern.',
    settings_name_saved: 'Name gespeichert',
    settings_player_added: 'Spieler hinzugefügt',
    settings_loc_added: 'Anbieter hinzugefügt',
    settings_max_primary: 'Maximal 3 Standard-Anbieter möglich',
    settings_game_added: 'Spiel hinzugefügt',
    settings_import_done: 'Alte Daten übernommen!',
    settings_backup_exported: 'Backup exportiert',
    settings_invalid_format: 'Ungültiges Format',
    settings_backup_imported: 'Backup importiert',
    settings_import_error: 'Fehler beim Import',
    settings_reset_title: 'Alle Cloud-Daten löschen?',
    settings_reset_desc: 'Alle eigenen Einträge, Spieler, Anbieter und Spiele werden gelöscht.',
    settings_reset_done: 'Zurückgesetzt',
    settings_deleting: 'Wird gelöscht…',
    settings_delete_error: 'Konto konnte nicht gelöscht werden',

    // Trips
    trips_no_friends_invite: 'Noch keine bestätigten Freunde zum Einladen vorhanden.',
    trips_not_signed_in: 'Nicht eingeloggt',
    trips_need_name: 'Bitte Trip-Namen eingeben',
    trips_need_budget: 'Bitte dein geplantes Budget eingeben',
    trips_created: 'Casino Trip erstellt',
    trips_invite_tag: 'Einladung',
    trips_empty: 'Noch keine Casino Trips vorhanden. Erstelle deinen ersten Trip über den Plus-Knopf.',
    trips_past: 'Vergangene Trips',
    trips_invite_accepted: 'Einladung angenommen – bitte Budget eintragen',
    trips_invite_declined: 'Einladung abgelehnt',
    trips_over_prefix: 'Over +',
    trips_stake_label: 'Einsatz: ',
    trips_out_label: 'Raus: ',
    trips_expenses_label: 'Ausgaben: ',
    trips_all_invited: 'Alle deine Freunde sind bereits in dieser Gruppe oder wurden bereits eingeladen.',
    trips_loading_link: 'Link wird geladen…',
    trips_link_copied: 'Einladungslink kopiert',
    trips_copy_manual: 'Bitte Link manuell kopieren',
    trips_invite_sent: 'Einladung gesendet',
    trips_ended_view_only: 'Trip beendet · nur Ansicht',
    trips_over_budget_prefix: 'Over-Budget +',
    trips_budget_label: 'Budget: ',
    trips_for_play: 'Fürs Spielen: ',
    trips_available: 'Verfügbar: ',
    trips_topup_btn: '+ Top-up',
    trips_cashout_btn: 'Cashout',
    trips_finish_session: 'Besuch abschließen',
    trips_finish_game: 'Spiel abschließen',
    trips_start_session: 'Besuch starten',
    trips_start_game: 'Spiel starten',
    trips_expense_btn: '+ Ausgabe',
    trips_mode_budget_title: 'Modus & Budget ändern',
    trips_title_reload: 'Top-up / Over-Budget',
    trips_title_final_cashout: 'Cashout am Ende',
    trips_title_new_game: 'Neues Spiel',
    trips_title_settle: 'Auszahlung eintragen',
    trips_mode_saved: 'Modus & Budget gespeichert',
    trips_hit_numbers: 'Getroffene Zahlen:',
    trips_so_far_prefix: 'Bisher: ',
    trips_no_numbers: 'Noch keine Zahl eingetragen.',
    trips_number_not_saved: 'Zahl nicht gespeichert',
    trips_expense: 'Ausgabe',
    trips_edit: 'Bearbeiten',
    trips_open: 'offen',
    trips_expense_edit: 'Ausgabe bearbeiten',
    trips_expense_new: 'Neue Ausgabe',
    trips_expense_deleted: 'Ausgabe gelöscht',
    trips_expense_saved: 'Ausgabe gespeichert',
    trips_expense_del_title: 'Ausgabe löschen?',
    trips_expense_del_desc: 'Diese Ausgabe wird dauerhaft entfernt.',
    trips_amt_reload: 'Top-up Betrag',
    trips_amt_final: 'Restgeld am Ende',
    trips_remaining: 'Verbleibend: ',
    trips_active_prefix: 'Läuft: ',
    trips_game_details: 'Spieldetails',
    trips_session: 'Besuch',
    trips_log_numbers_prefix: 'Zahlen erfassen · ',
    trips_log_numbers_suffix: ' Treffer',
    trips_ready: 'Bereit',
    trips_status_open: 'Offen',
    trips_final_cashout_ph: 'Finaler Cashout (€)',
    trips_waiting_results: ' Teilnehmer hat/haben noch kein finales Ergebnis eingetragen.',
    trips_all_ready_hint: 'Alle Teilnehmer sind bereit – beim Abschließen wird die Bilanz in den Verlauf übernommen.',
    trips_not_all_complete: 'Noch nicht alle Bilanzen vollständig',
    trips_ended_toast: 'Trip beendet, alle Bilanzen im Verlauf',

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

    // Auth & errors
    err_rate_limit: 'Too many requests. Please wait a bit and try again.',
    err_invalid_email: 'Invalid email address.',
    err_not_authorized: 'Emails can’t be sent to this address right now.',
    err_same_password: 'New password must differ from the old one.',
    err_weak_password: 'Password is too short or too weak.',
    err_session_expired: 'Link expired. Please request a new one.',
    err_no_connection: 'No connection. Check your internet.',
    err_send_failed: 'Could not send the link.',
    err_pw_min: 'Password must be at least 6 characters.',
    err_pw_mismatch: 'Passwords do not match.',
    err_pw_save_failed: 'Could not save the password.',
    err_login_missing: 'Enter a valid email and password (min. 6 characters).',
    err_name_missing: 'Enter a display name.',
    err_email_unconfirmed: 'Your email address is not confirmed yet. Check your inbox (and spam folder) for the confirmation link.',
    toast_pw_changed: 'Password updated',
    toast_account_created_confirm: 'Account created – check your email to confirm',
    toast_logged_out: 'Signed out',
    toast_link_expired: 'Link expired',
    toast_link_invalid_expired: 'Link invalid or expired',
    toast_joined_group: 'Joined group!',
    pwd_show: 'Show password',
    pwd_hide: 'Hide password',

    // Entry & Split
    bet_type_single: 'Single bet',
    bet_type_combo: 'Combo bet',
    bet_win_prefix: 'Win: ',
    bet_win_empty: 'Win: –',
    bet_place: 'Place bet',
    entry_save: 'Save entry',
    toast_need_stake: 'Enter the stake first',
    toast_loc_added: 'Provider added',
    toast_need_amount: 'Enter an amount',
    toast_need_odds: 'Enter odds (min. 1.01)',
    toast_need_result_zero: 'Payout missing – enter 0 for a total loss',
    toast_date_future: 'Date can’t be in the future',
    toast_save_error: 'Error while saving',
    toast_saved: 'Saved',
    toast_need_total: 'Enter total amount first',
    toast_over_total: 'Can’t exceed total amount',
    toast_need_players_loc: 'Select players & provider',
    toast_need_total_amt: 'Enter total amount',
    toast_need_own_player: 'Also select one of your own players',
    toast_shared_split_saved: 'Shared split saved',
    toast_split_saved: 'Split saved',

    // Feed
    open_seat: 'Open seat',
    deleted_account: 'Deleted account',
    friend: 'Friend',
    via_link: 'Via link',
    view_trip: 'View trip',
    no_matches: 'No matches.',
    no_entries: 'No entries yet.',
    payout_label: 'Payout:',
    deposit_label: 'Deposit:',
    settle_bet: 'Settle bet',
    cashout: 'Cash out',
    bet_won: 'Bet won',
    bet_lost: 'Bet lost',
    bet_open: 'Open bet',
    shared_split: 'Shared split',
    split: 'Split',
    confirm_del_shared_split_title: 'Delete shared split?',
    confirm_del_shared_split_desc: 'It will disappear for EVERYONE involved.',
    confirm_del_split_title: 'Delete split group?',
    confirm_del_split_desc: 'All entries in this split session will be removed.',
    confirm_del_entry_title: 'Delete entry?',
    confirm_del_entry_desc: 'This entry will be permanently removed from history.',
    toast_deleted: 'Deleted',
    toast_filters_reset: 'Filters reset',

    // Friends
    toast_no_code: 'No code available',
    toast_code_copied: 'Code copied: ',
    toast_copy_blocked: 'Copy blocked – select manually',
    toast_copy_failed: 'Copy failed',
    toast_code_not_found: 'No account found with this code',
    toast_self_add: 'You can’t add yourself',
    toast_already_friends: 'Already friends',
    toast_request_exists: 'Request already exists',
    toast_request_sent: 'Request sent to ',
    toast_request_failed: 'Request failed',
    toast_save_failed: 'Could not save',
    eye_show: 'Show: ',
    eye_hide: 'Hide: ',
    hidden_friends_prefix: 'Hidden friends (',
    last_active_none: 'no activity yet',
    last_active_today: 'today',
    last_active_yesterday: 'yesterday',
    last_active_days_prefix: '',
    last_active_days_suffix: ' days ago',
    req_incoming: 'Incoming',
    req_pending: 'Pending',
    toast_friend_accepted: 'Friend request accepted',
    toast_request_declined: 'Request declined',
    toast_request_canceled: 'Request canceled',
    confirm_remove_friend_title: 'Remove friend?',
    confirm_remove_friend_desc_suffix: ' will be removed from your friends list.',
    toast_friend_removed: 'Friend removed',
    you: 'You',

    // Chart & Record & Stats
    chart_no_results: 'No entries with a result yet.',
    record_empty_list: 'No wins logged yet',
    record_need_stake: 'Enter the stake',
    record_result_gt_stake: 'Payout must be higher than the stake',
    record_not_saved: 'Record not saved',
    record_saved: 'Record saved',
    stats_no_players: 'No player stats yet.',
    stats_no_data: 'No data',
    stats_no_entries: 'No entries',
    stats_out_short: 'Out: ',
    stats_in_short: 'In: ',

    // Settings
    settings_no_players: 'No players added yet.',
    settings_no_locations: 'No providers added yet.',
    settings_primary_on: '★ Default',
    settings_primary_off: '☆ Set default',
    settings_need_name: 'Enter a display name',
    settings_name_error: 'Couldn’t save name. Try again.',
    settings_name_partial: 'Name only partially saved. Save again.',
    settings_name_saved: 'Name saved',
    settings_player_added: 'Player added',
    settings_loc_added: 'Provider added',
    settings_max_primary: 'Up to 3 default providers allowed',
    settings_game_added: 'Game added',
    settings_import_done: 'Old data imported!',
    settings_backup_exported: 'Backup exported',
    settings_invalid_format: 'Invalid format',
    settings_backup_imported: 'Backup imported',
    settings_import_error: 'Import failed',
    settings_reset_title: 'Delete all cloud data?',
    settings_reset_desc: 'All your entries, players, providers, and games will be deleted.',
    settings_reset_done: 'Reset',
    settings_deleting: 'Deleting…',
    settings_delete_error: 'Couldn’t delete account',

    // Trips
    trips_no_friends_invite: 'No confirmed friends available to invite.',
    trips_not_signed_in: 'Not signed in',
    trips_need_name: 'Enter a trip name',
    trips_need_budget: 'Enter your planned budget',
    trips_created: 'Casino trip created',
    trips_invite_tag: 'Invite',
    trips_empty: 'No casino trips yet. Create your first trip with the plus button.',
    trips_past: 'Past trips',
    trips_invite_accepted: 'Invite accepted – enter your budget',
    trips_invite_declined: 'Invite declined',
    trips_over_prefix: 'Over +',
    trips_stake_label: 'Stake: ',
    trips_out_label: 'Out: ',
    trips_expenses_label: 'Expenses: ',
    trips_all_invited: 'All your friends are already in this group or invited.',
    trips_loading_link: 'Loading link…',
    trips_link_copied: 'Invite link copied',
    trips_copy_manual: 'Copy link manually',
    trips_invite_sent: 'Invite sent',
    trips_ended_view_only: 'Trip ended · view only',
    trips_over_budget_prefix: 'Over budget +',
    trips_budget_label: 'Budget: ',
    trips_for_play: 'For play: ',
    trips_available: 'Available: ',
    trips_topup_btn: '+ Top-up',
    trips_cashout_btn: 'Cash-out',
    trips_finish_session: 'Finish session',
    trips_finish_game: 'Finish game',
    trips_start_session: 'Start session',
    trips_start_game: 'Start game',
    trips_expense_btn: '+ Expense',
    trips_mode_budget_title: 'Change mode & budget',
    trips_title_reload: 'Top-up / Over budget',
    trips_title_final_cashout: 'Final cash-out',
    trips_title_new_game: 'New game',
    trips_title_settle: 'Enter payout',
    trips_mode_saved: 'Mode & budget saved',
    trips_hit_numbers: 'Hit numbers:',
    trips_so_far_prefix: 'So far: ',
    trips_no_numbers: 'No numbers logged yet.',
    trips_number_not_saved: 'Number not saved',
    trips_expense: 'Expense',
    trips_edit: 'Edit',
    trips_open: 'open',
    trips_expense_edit: 'Edit expense',
    trips_expense_new: 'New expense',
    trips_expense_deleted: 'Expense deleted',
    trips_expense_saved: 'Expense saved',
    trips_expense_del_title: 'Delete expense?',
    trips_expense_del_desc: 'This expense will be permanently removed.',
    trips_amt_reload: 'Top-up amount',
    trips_amt_final: 'Remaining cash',
    trips_remaining: 'Remaining: ',
    trips_active_prefix: 'Active: ',
    trips_game_details: 'Game details',
    trips_session: 'Session',
    trips_log_numbers_prefix: 'Log numbers · ',
    trips_log_numbers_suffix: ' hits',
    trips_ready: 'Ready',
    trips_status_open: 'Open',
    trips_final_cashout_ph: 'Final cash-out (€)',
    trips_waiting_results: ' member(s) still need to enter a final result.',
    trips_all_ready_hint: 'All members ready – summary will be moved to history on finish.',
    trips_not_all_complete: 'Not all summaries complete yet',
    trips_ended_toast: 'Trip ended, all summaries in history',

    map: {
      // Auth & Navigation
      'Trackkit lädt…': 'Loading Trackkit…',
      'Erneut versuchen': 'Try again',
      'Passwort vergessen?': 'Forgot password?',
      'Angemeldet bleiben': 'Keep me signed in',
      'Zurück zum Login': 'Back to sign in',
      'Neues Passwort vergeben': 'Set a new password',
      'Passwort wiederholen': 'Repeat password',
      'Passwort speichern': 'Save password',
      'Abbrechen': 'Cancel',
      'Casino Trips': 'Casino Trips',
      'Trips': 'Trips',
      'Datum & Uhrzeit': 'Date & time',
      'Achtung: Freunde sehen gegenseitig den privaten Verlauf mit Beträgen, Anbieter, Notizen und Uhrzeit. Von Trips nur die Abschlussbilanz.': 'Note: Friends see each other’s private history with amounts, venue, notes and time. For trips only the final summary.',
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

      // Eintragen & Split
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
      'Quote': 'Odds',
      'Informationen': 'Details',
      'Cashout': 'Cash out',
      'Gewinn: –': 'Win: –',
      'Wette Platzieren': 'Place bet',
      'Eintrag Speichern': 'Save entry',
      'Ergebnis der Einzahlung': 'Payout / Result',
      'Spieler (mind. 2 wählen)': 'Players (select min. 2)',
      'Gesamtbetrag im Topf': 'Total pot amount',
      'Gesamtbudget:': 'Total budget:',
      'Für diesen Trip fehlt noch dein Budget.': 'Your budget for this trip is still missing.',
      'Budget eintragen': 'Enter budget',
      'Betrag eingeben': 'Enter amount',
      'Spielart': 'Game type',
      'Bitte wählen': 'Please select',
      'Tablegame': 'Table game',
      'Multigame-Terminal': 'Multi-game terminal',
      'Slot machine': 'Slot machine',
      'Notiz': 'Note',
      'Zahlen erfassen': 'Log numbers',
      'Speichern →': 'Save →',
      '0 gewählt': '0 selected',
      '+ Freunde hinzufügen': '+ Add friends',
      'Wähle die Freunde die Teil des Eintrags werden sollen.': 'Select the friends to include in this entry.',
      'Aufteilung': 'Split ratio',
      'Gleichmäßig teilen': 'Split equally',
      'Gleichmäßig aufteilen': 'Split evenly',
      'Bitte oben mindestens 2 Spieler auswählen.': 'Please select at least 2 players above.',
      'Bitte mindestens 2 Spieler auswählen.': 'Select at least 2 players.',
      'Gesamt-Ergebnis': 'Total payout (optional)',

      // Filter & Verlauf & Übersicht
      'Alle Spieler': 'All players',
      'Alle Anbieter': 'All providers',
      'Alle Spiele': 'All games',
      'Alle Zeit': 'All time',
      'Alle': 'All time',
      'Dieser Monat': 'This month',
      'Heute': 'Today',
      'Reset': 'Reset',
      'Filter aktiv': 'Filter active',
      '0 Treffer': '0 matches',
      'Löschen': 'Delete',
      'Abbrechen': 'Cancel',
      'Schließen': 'Close',
      'Gesamt Einzahlungen': 'Total Deposits',
      'Gesamte Auszahlungen': 'Total Payouts',
      'Erfasste Auszahlungen': 'Recorded Payouts',
      'Summe der Auszahlungen': 'Sum of payouts',
      'Netto Profit / Verlust': 'Net Profit / Loss',
      'Basis (Einzahlungen mit Ergebnis)': 'Basis (deposits with payout)',
      'Höchstgewinn': 'Biggest win',
      'Noch kein Höchstgewinn': 'No big win yet',
      'Einsatz': 'Stake',
      'Auszahlung': 'Payout',
      'Datum und Uhrzeit': 'Date & time',
      'Zurück': 'Back',
      'Gesamt-Verlauf': 'Overall Trend',
      'Netto-Verlauf': 'Net Trend',
      'Kumuliert aus Einzahlungen mit Ergebnis': 'Cumulative from deposits with a result',
      'Rangliste': 'Leaderboard',
      'Tippen für Details': 'Tap for details',
      'Anzahl Einträge': 'Entries',
      'Ø Einzahlung': 'Avg. Deposit',
      'Nach Anbieter': 'By Provider',
      'Letzte Aktivitäten': 'Recent Activity',
      'Statistik': 'Stats',

      // Freunde
      'Code / Adden': 'Code / Add',
      'Alle Freunde': 'All friends',
      'Ausgeblendete Freunde': 'Hidden friends',
      'Zurück zu Freunde': 'Back to Friends',
      'Gesamt-Statistiken über alle bestätigten Freunde': 'Combined stats across all confirmed friends',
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

      // Casino Trips
      'Wähle ein Event aus, um Stats, Graph & Rangliste zu öffnen': 'Pick an event to open stats, chart & leaderboard',
      'Neuer Trip': 'New trip',
      'Casino Trip-Einladungen': 'Casino trip invites',
      'Trip-Name': 'Trip name',
      'Start (optional)': 'Start (optional)',
      'Ende (optional)': 'End (optional)',
      'Tracking & Budget wählen': 'Choose tracking & budget',
      'Minimal · Trip-Gesamtbudget': 'Minimal · Total trip budget',
      'Startbudget & finaler Cash-out.': 'Starting budget & final cash-out.',
      'Mittel · Besuche': 'Medium · Sessions',
      'Budget & Cash-out pro Session.': 'Budget & cash-out per session.',
      'Detailliert · Spiele': 'Detailed · Games',
      'Für jedes Spiel Buy-in & Cash-out einzeln.': 'Buy-in & cash-out for each game.',
      'Dein geplantes Budget (€)': 'Your planned budget (€)',
      'Trip erstellen': 'Create trip',
      'Gruppe': 'Group',
      '0 Mitglieder': '0 members',
      'Mitglied': 'Member',
      'Trip löschen': 'Delete trip',
      'Trip beenden': 'End trip',
      'Kumuliert aus allen Mitgliedern': 'Cumulative across all members',
      'Trip-Rangliste': 'Trip leaderboard',
      'Trip-Verlauf': 'Trip log',
      'Alle Einträge dieses Trips.': 'All entries for this trip.',

      // Verwalten, Einstellungen & Modals
      'Spieler verwalten': 'Manage Players',
      'Füge neue Freunde hinzu oder entferne Namen.': 'Add new friends or remove names.',
      'Hinzufügen': 'Add',
      'Entfernen': 'Remove',
      'Anbieter verwalten': 'Manage Providers',
      'Markiere bis zu 3 Anbieter als Standard – sie erscheinen zentriert direkt beim Eintragen.': 'Pin up to 3 providers as default – they appear centered when logging.',
      '0 / 3 Standard': '0 / 3 pinned',
      '★ Standard': '★ Default',
      '☆ Als Standard': '☆ Set Default',
      'Spiele (Autocomplete)': 'Games (Autocomplete)',
      'Basis-Liste für die Vorschläge unter „Spiel“. Bereits eingetragene Spiele aus dem Verlauf werden automatisch ergänzt.': 'Base list for suggestions under "Game". Games from history are added automatically.',
      'Alte lokale Daten gefunden': 'Old local data found',
      'Jetzt in Cloud übernehmen': 'Import to cloud',
      'Ausblenden': 'Dismiss',
      'Backup & Daten zurücksetzen': 'Backup & Reset Data',
      'Deine Daten liegen sicher in deinem privaten Cloud-Account (Supabase).': 'Your data is safely stored in your private cloud account (Supabase).',
      'Backup exportieren (JSON)': 'Export Backup (JSON)',
      'Backup importieren': 'Import Backup',
      'Alle Daten zurücksetzen': 'Reset All Data',
      'Gefahrenbereich': 'Danger zone',
      'Konto löschen': 'Delete account',
      'Löscht deinen Login und alle persönlichen Daten endgültig. Das lässt sich nicht rückgängig machen.': 'Permanently deletes your login and all personal data. This cannot be undone.',
      'Eintrag löschen?': 'Delete entry?',
      'Dieser Eintrag wird dauerhaft aus dem Verlauf entfernt.': 'This entry will be permanently removed from history.',
      'Wette auswerten': 'Settle bet',
      'Auszahlungsbetrag eingeben.': 'Enter payout amount.',
      'Als Cashout markieren': 'Mark as cash-out',
      'Mitglied einladen': 'Invite member',
      'Wähle einen Freund oder teile den Link.': 'Pick a friend or share the link.',
      'Deine Freunde': 'Your friends',
      'Einladungslink': 'Invite link',
      'Auch für Leute, mit denen du nicht befreundet bist.': 'Works for people you’re not friends with.',
      'Fertig': 'Done',
      'Neuer Eintrag': 'New entry',
      'Wird in diesem Trip gespeichert.': 'Saved to this trip.',
      'Budget (€)': 'Budget (€)',
      'Auszahlung (opt.)': 'Payout (opt.)',
      'Anbieter / Ort': 'Provider / Venue',
      'Notiz (opt.)': 'Note (opt.)',
      'Getroffene Zahlen': 'Hit numbers',
      'Letzte löschen': 'Undo last',
      'Neue Ausgabe': 'New expense',
      'Aus dem Trip-Budget bezahlt. Zählt nicht als Spielverlust.': 'Paid from trip budget. Doesn’t count as a gambling loss.',
      'Wofür?': 'What for?',
      'Lege fest, wie genau du diesen Trip erfassen willst.': 'Choose how detailed you want to track this trip.',
      'Trip beenden & Bilanz sichern': 'End trip & lock summary',
      'Alle Teilnehmer müssen ihren finalen Cashout eintragen, bevor der Trip archiviert und in den Verlauf übernommen wird.': 'All members must enter their final cash-out before the trip is archived and moved to history.',
      'Trip abschließen & übernehmen': 'Finish & archive trip',
      'Konto endgültig löschen?': 'Delete account permanently?',
      'Tippe zur Bestätigung LÖSCHEN ein:': 'Type DELETE to confirm:',
      'Endgültig löschen': 'Delete permanently'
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
  'z.B. Gates of Olympus…': 'e.g. Gates of Olympus…',
  'Suchen…': 'Search…',
  'Trip-Name': 'Trip name',
  'z.B. King’s Resort, Holland Casino…': 'e.g. King’s Resort, Holland Casino…',
  'z.B. 200': 'e.g. 200',
  'z.B. Spielbank, Stake…': 'e.g. Casino, Stake…',
  'z.B. Abend 1…': 'e.g. Evening 1…',
  'z.B. Getränke, Essen…': 'e.g. Drinks, food…',
  'Finaler Cashout (€)': 'Final cash-out (€)',
  'Einsatz': 'Stake',
  'Auszahlung': 'Payout'
};

var REVERSE_PLACEHOLDER_MAP = {};
Object.keys(PLACEHOLDER_MAP).forEach(function (deText) {
  REVERSE_PLACEHOLDER_MAP[PLACEHOLDER_MAP[deText]] = deText;
});

var ATTR_MAP = {
  'Passwort anzeigen': 'Show password',
  'Passwort verbergen': 'Hide password',
  'Freund hinzufügen / Code verwalten': 'Add friend / Manage code',
  'Freund hinzufügen': 'Add friend',
  'Casino Trip erstellen / Leute einladen': 'Create casino trip / Invite people',
  'Casino Trip erstellen': 'Create casino trip',
  'Einstellungen': 'Settings',
  'Filter zurücksetzen': 'Reset filters',
  'Verlauf durchsuchen': 'Search history',
  'Suchbegriff': 'Search query',
  'Höchstgewinn eintragen': 'Log big win',
  'Zwischen Euro und X wechseln': 'Switch between currency and X',
  'Spiel': 'Game',
  'Einsatz': 'Stake',
  'Auszahlung': 'Payout',
  'Datum und Uhrzeit': 'Date & time',
  'Alle Höchstgewinne zeigen': 'Show all big wins',
  'Zurück zu Freunde': 'Back to Friends',
  'Zurück zu Gruppen': 'Back to Groups',
  'Zurück': 'Back',
  'Schließen': 'Close',
  'Komma': 'Decimal comma',
  'Löschen': 'Delete'
};

var REVERSE_ATTR_MAP = {};
Object.keys(ATTR_MAP).forEach(function (deText) {
  REVERSE_ATTR_MAP[ATTR_MAP[deText]] = deText;
});

var LS_CURRENCY = 'trackkit_currency_v1';
var CURRENCY_SYMBOLS = { EUR: '€', USD: '$', GBP: '£', CHF: 'CHF' };
export let currentCurrency = safeReadLS(LS_CURRENCY, 'EUR');
if (!CURRENCY_SYMBOLS[currentCurrency]) currentCurrency = 'EUR';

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
  var selector = 'h1, h2, h3, h4, p, label, button, span, option, summary';
  document.querySelectorAll(selector).forEach(function (el) {
    // Nur echte Textknoten ersetzen, damit Icons/Badges erhalten bleiben
    if (el.children.length === 0) {
      var txt = el.textContent.trim();
      if (dict[txt]) el.textContent = dict[txt];
      return;
    }
    Array.from(el.childNodes).forEach(function (node) {
      if (node.nodeType !== Node.TEXT_NODE) return;
      var raw = node.nodeValue;
      var trimmed = raw.trim();
      if (!trimmed || !dict[trimmed]) return;
      node.nodeValue = raw.replace(trimmed, dict[trimmed]);
    });
  });

  var pDict = currentLang === 'en' ? PLACEHOLDER_MAP : REVERSE_PLACEHOLDER_MAP;
  document.querySelectorAll('input[placeholder]').forEach(function (inp) {
    var ph = inp.getAttribute('placeholder');
    if (pDict[ph]) inp.setAttribute('placeholder', pDict[ph]);
  });

  var aDict = currentLang === 'en' ? ATTR_MAP : REVERSE_ATTR_MAP;
  ['aria-label', 'title'].forEach(function (attr) {
    document.querySelectorAll('[' + attr + ']').forEach(function (el) {
      var val = el.getAttribute(attr);
      if (aDict[val]) el.setAttribute(attr, aDict[val]);
    });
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