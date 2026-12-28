// Colors for accounts and credit cards, taken from Philippine banks, e-wallets and digital banks.
// Stored by key, so hex values can be tuned later without touching saved data.
// Backgrounds are brand colors mixed 55% toward white for a softer, pastel look; text is dark for contrast.
// Check the base brand colors against each brand's guidelines before release.
export const ACCOUNT_COLORS = {
  white: { label: 'White', bg: '#FFFFFF', fg: '#1F2937' },
  gcash: { label: 'GCash', bg: '#8CC4FF', fg: '#1F2937' },
  bdo: { label: 'BDO', bg: '#8CB7D8', fg: '#1F2937' },
  bpi: { label: 'BPI', bg: '#DE9498', fg: '#1F2937' },
  maya: { label: 'Maya', bg: '#99DFBC', fg: '#1F2937' },
  landbank: { label: 'Landbank', bg: '#8CC8A8', fg: '#1F2937' },
  metrobank: { label: 'Metrobank', bg: '#8CABC4', fg: '#1F2937' },
  unionbank: { label: 'UnionBank', bg: '#F9BC9B', fg: '#1F2937' },
  pnb: { label: 'PNB', bg: '#8CA0C5', fg: '#1F2937' },
  gotyme: { label: 'GoTyme', bg: '#8CD8BC', fg: '#1F2937' },
  'security-bank': { label: 'Security Bank', bg: '#E693A1', fg: '#1F2937' },
  rcbc: { label: 'RCBC', bg: '#91B7D8', fg: '#1F2937' },
  seabank: { label: 'SeaBank', bg: '#F7C49C', fg: '#1F2937' },
  tonik: { label: 'Tonik', bg: '#A79ABC', fg: '#1F2937' },
  graphite: { label: 'Graphite', bg: '#A0A2A5', fg: '#1F2937' },
} as const;

export type AccountColor = keyof typeof ACCOUNT_COLORS;
export const ACCOUNT_COLOR_KEYS = Object.keys(ACCOUNT_COLORS) as AccountColor[];
export const DEFAULT_ACCOUNT_COLOR: AccountColor = 'graphite';
// Color preselected when a new account or credit card is created.
export const NEW_ITEM_COLOR: AccountColor = 'white';

export const isAccountColor = (value: string): value is AccountColor =>
  Object.prototype.hasOwnProperty.call(ACCOUNT_COLORS, value);

// Spreads colors across a list so neighbouring accounts look different.
export const colorForIndex = (index: number): AccountColor =>
  ACCOUNT_COLOR_KEYS[index % ACCOUNT_COLOR_KEYS.length];
