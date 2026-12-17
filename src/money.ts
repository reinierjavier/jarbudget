// All amounts are integer centavos. Dates are ISO "YYYY-MM-DD" in storage, "MM-DD-YYYY" on screen.

export const parseMoney = (s: string): number | null => {
  const t = s.replace(/[₱,\s]/g, '');
  if (!/^\d+(\.\d{1,2})?$/.test(t)) return null;
  const [w, f = ''] = t.split('.');
  return parseInt(w, 10) * 100 + parseInt((f + '00').slice(0, 2), 10);
};

export const fmt = (c: number, sign = false) => {
  const a = Math.abs(c);
  const w = String(Math.floor(a / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const s = `₱${w}.${String(a % 100).padStart(2, '0')}`;
  return c < 0 ? `−${s}` : sign && c > 0 ? `+${s}` : s;
};

const pad = (n: number) => String(n).padStart(2, '0');
export const isoOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => isoOf(new Date());
export const thisMonth = () => today().slice(0, 7);

export const shiftMonth = (ym: string, n: number) => {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + n, 1);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
};

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const monthLabel = (ym: string) => {
  const [y, m] = ym.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};

export const toDisplay = (iso: string) => {
  const [y, m, d] = iso.split('-');
  return `${m}-${d}-${y}`;
};

export const maskDate = (raw: string) => {
  const d = raw.replace(/\D/g, '').slice(0, 8);
  if (d.length > 4) return `${d.slice(0, 2)}-${d.slice(2, 4)}-${d.slice(4)}`;
  if (d.length > 2) return `${d.slice(0, 2)}-${d.slice(2)}`;
  return d;
};

export const parseDate = (s: string): string | null => {
  const m = s.match(/^(\d{2})-(\d{2})-(\d{4})$/);
  if (!m) return null;
  const iso = `${m[3]}-${m[1]}-${m[2]}`;
  const dt = new Date(`${iso}T00:00:00`);
  return isNaN(dt.getTime()) || dt.getMonth() + 1 !== Number(m[1]) ? null : iso;
};

export const fundingStatus = (funded: number, target: number) =>
  funded >= target ? 'Fully Funded' : funded > 0 ? 'Partially Funded' : 'Not Funded';

// Within < 90%, Near Limit 90–100%, Over Budget > 100% (PRD section 19.1).
export const budgetStatus = (spent: number, budget: number | null) => {
  if (spent === 0) return 'No Activity';
  if (budget == null) return 'No budget';
  if (spent / budget < 0.9) return 'Within Budget';
  return spent <= budget ? 'Near Limit' : 'Over Budget';
};

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
// Day header for grouped rows, e.g. "Mon, Mar 7".
export const dayLabel = (iso: string) => {
  const d = new Date(`${iso}T00:00:00`);
  return `${DAYS[d.getDay()]}, ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getDate()}`;
};
