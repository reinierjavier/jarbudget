// Shared helpers for the test suite. The tests run the real src/ code against an in-memory SQLite
// (see shims/), so they check the same ledger logic the app uses.
import { db, accounts, jars, debtPeople, debtTotals, UNALLOC } from '../src/db';
import { NEW_ITEM_COLOR } from '../src/account-colors';

export { NEW_ITEM_COLOR, UNALLOC };
export const q = <T = any>(sql: string, p: any[] = []) => db.getAllSync(sql, p) as T[];
export const one = <T = any>(sql: string, p: any[] = []) => (db.getFirstSync(sql, p) ?? null) as T | null;
export const accBal = (name: string) => accounts().find((a) => a.name === name)!.balance;
export const acc = (name: string) => accounts().find((a) => a.name === name)!.id;
export const cardId = (name: string) => q<{ id: string }>('SELECT id FROM cards WHERE name = ?', [name])[0].id;
export const jarId = (name: string) => jars('2026-12', true).find((j) => j.name === name)!.id;
export const jarBal = (id: string) => jars('2026-12', true).find((j) => j.id === id)!.balance;
export const personId = (name: string) => debtPeople('2026-12', true).find((p) => p.name === name)!.id;
export const personBal = (name: string) => debtPeople('2026-12', true).find((p) => p.name === name)!.balance;
export const txIdWhere = (sql: string, p: any[] = []) => q<{ id: string }>(sql, p)[0].id;

let passes = 0;
const failed: string[] = [];

export function test(name: string, fn: () => void) {
  try {
    fn();
    passes++;
    console.log(`  ok    ${name}`);
  } catch (e: any) {
    failed.push(name);
    console.log(`  FAIL  ${name}\n        -> ${e?.message ?? e}`);
  }
}

export function eq(actual: unknown, expected: unknown, label = '') {
  if (actual !== expected) {
    throw new Error(`${label ? label + ': ' : ''}expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

// Asserts that fn throws. If `part` is given, the message must contain it.
export function throws(fn: () => unknown, part?: string) {
  try {
    fn();
  } catch (e: any) {
    if (part && !String(e.message).includes(part)) {
      throw new Error(`threw "${e.message}" but expected the message to include "${part}"`);
    }
    return e.message as string;
  }
  throw new Error('expected an error, but none was thrown');
}

// Ledger rules that must hold after every write.
export function invariants(where = '') {
  const bad = (m: string) => {
    throw new Error(`invariant broken${where ? ' (' + where + ')' : ''}: ${m}`);
  };
  if (one<{ n: number }>('SELECT COUNT(*) n FROM postings p JOIN jars j ON j.id = p.jar_id WHERE j.is_debt = 1')!.n) {
    bad('cash postings reference a Debt JAR');
  }
  if (one<{ n: number }>('SELECT COUNT(*) n FROM postings p JOIN transactions t ON t.id = p.tx_id WHERE t.deleted = 1')!.n) {
    bad('a deleted transaction still has cash postings');
  }
  if (one<{ n: number }>('SELECT COUNT(*) n FROM debt_postings p JOIN transactions t ON t.id = p.tx_id WHERE t.deleted = 1')!.n) {
    bad('a deleted transaction still has debt postings');
  }
  if (one<{ n: number }>(`SELECT COUNT(*) n FROM transactions c WHERE c.paid_tx_id IS NOT NULL AND NOT EXISTS
      (SELECT 1 FROM transactions p WHERE p.id = c.paid_tx_id AND p.kind = 'card_payment' AND p.deleted = 0)`)!.n) {
    bad('a paid card charge points at a missing card payment');
  }
  const mismatched = q<{ id: string; amount: number; s: number | null }>(
    `SELECT p.id, p.amount, (SELECT SUM(c.amount) FROM transactions c WHERE c.paid_tx_id = p.id) s
     FROM transactions p WHERE p.kind = 'card_payment' AND p.deleted = 0`,
  ).filter((r) => (r.s ?? 0) !== r.amount);
  if (mismatched.length) bad('a card payment does not equal the sum of the charges it paid');
  if (one<{ n: number }>(`SELECT COUNT(*) n FROM transactions c WHERE c.debt_paid_tx_id IS NOT NULL AND NOT EXISTS
      (SELECT 1 FROM transactions p WHERE p.id = c.debt_paid_tx_id AND p.deleted = 0)`)!.n) {
    bad('a settled debt item points at a missing settlement');
  }
  for (const a of accounts()) {
    const s = one<{ s: number }>('SELECT COALESCE(SUM(amount),0) s FROM postings WHERE account_id = ?', [a.id])!.s;
    if (s !== a.balance) bad(`account ${a.name} balance does not match its postings`);
  }
  const debtSum = one<{ s: number }>('SELECT COALESCE(SUM(amount),0) s FROM debt_postings')!.s;
  const debtJarSum = jars('2026-12', true).filter((j) => j.is_debt === 1).reduce((s, j) => s + j.balance, 0);
  if (debtSum !== debtJarSum) bad('debt JAR balances do not add up to the debt postings');
  const t = debtTotals();
  if (t.you_owe - t.owed_to_you !== debtSum) bad('debt totals (owed to you / you owe) do not match the balances');
}

// Prints the totals and sets the exit code. Call once at the end of each test file.
export function finish(file: string) {
  console.log(`\n${file}: ${passes} passed, ${failed.length} failed`);
  if (failed.length) {
    console.log('Failed:\n - ' + failed.join('\n - '));
    process.exit(1);
  }
  process.exit(0);
}
