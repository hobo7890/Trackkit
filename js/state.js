// Gemeinsame Daten, die mehrere Bereiche der App lesen und ändern

export const DEFAULT_GAMES = ['Blackjack', 'Roulette', 'Book of Ra', 'Book of Dead', 'Eye of Horus', 'Gates of Olympus', 'Sweet Bonanza'];

export const MAX_PRIMARY_LOCATIONS = 3;

export const state = {
  currentUser: null,
  myProfile: null,
  players: [],
  locations: [],
  primaryLocations: [],
  games: DEFAULT_GAMES.slice(),
  entries: [],
  friendEntries: [],
  friendships: [],
  friendProfilesMap: {},
  userGroups: [],
  groupMemberRowsMap: {},
  myPendingGroupInvites: [],
  activeGroupId: null,
  groupMembersMap: {}, // { groupId: [user_id, ...] } nur 'accepted'
  selectedPlayer: '', // Auswahl im Eingabeformular
  selectedLocation: '',
  activeTab: 'add',
};
