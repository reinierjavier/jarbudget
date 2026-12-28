// Colors for accounts and credit cards, taken from Philippine banks, e-wallets and digital banks.
// Stored by key, so hex values can be tuned later without touching saved data.
// Hex values are approximate brand colors; check them against each brand's guidelines before release.
export const ACCOUNT_COLORS = {
  gcash: { label: 'GCash', bg: '#007DFE', fg: '#FFFFFF' },
  bdo: { label: 'BDO', bg: '#0060A9', fg: '#FFFFFF' },
  bpi: { label: 'BPI', bg: '#B5121B', fg: '#FFFFFF' },
  maya: { label: 'Maya', bg: '#1DB86B', fg: '#FFFFFF' },
  landbank: { label: 'Landbank', bg: '#00843D', fg: '#FFFFFF' },
  metrobank: { label: 'Metrobank', bg: '#00457C', fg: '#FFFFFF' },
  unionbank: { label: 'UnionBank', bg: '#F26B21', fg: '#FFFFFF' },
  pnb: { label: 'PNB', bg: '#002B7F', fg: '#FFFFFF' },
  gotyme: { label: 'GoTyme', bg: '#00A86B', fg: '#FFFFFF' },
  'security-bank': { label: 'Security Bank', bg: '#C8102E', fg: '#FFFFFF' },
  rcbc: { label: 'RCBC', bg: '#0A5EA8', fg: '#FFFFFF' },
  seabank: { label: 'SeaBank', bg: '#EE7D22', fg: '#FFFFFF' },
  tonik: { label: 'Tonik', bg: '#3B1F6B', fg: '#FFFFFF' },
  graphite: { label: 'Graphite', bg: '#2C3138', fg: '#FFFFFF' },
} as const;

export type AccountColor = keyof typeof ACCOUNT_COLORS;
export const ACCOUNT_COLOR_KEYS = Object.keys(ACCOUNT_COLORS) as AccountColor[];
export const DEFAULT_ACCOUNT_COLOR: AccountColor = 'graphite';

export const isAccountColor = (value: string): value is AccountColor =>
  Object.prototype.hasOwnProperty.call(ACCOUNT_COLORS, value);

// Spreads colors across a list so neighbouring accounts look different.
export const colorForIndex = (index: number): AccountColor =>
  ACCOUNT_COLOR_KEYS[index % ACCOUNT_COLOR_KEYS.length];
