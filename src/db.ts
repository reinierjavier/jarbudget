import * as SQLite from 'expo-sqlite';
import { notify } from './store';

// Ledger model: every money movement is a transaction plus one or more postings.
// A posting moves an amount inside one account and one JAR. Balances are sums of postings.
// Unallocated Funds is the JAR with id UNALLOC. Deleting a transaction removes its postings.
export const db = SQLite.openDatabaseSync('household.db');
export const UNALLOC = 'unallocated';

db.execSync(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS jars (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, is_budget INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS jar_targets (jar_id TEXT NOT NULL, effective_month TEXT NOT NULL, amount INTEGER NOT NULL, PRIMARY KEY (jar_id, effective_month));
CREATE TABLE IF NOT EXISTS categories (id TEXT PRIMARY KEY, name TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS category_budgets (category_id TEXT NOT NULL, effective_month TEXT NOT NULL, amount INTEGER, PRIMARY KEY (category_id, effective_month));
CREATE TABLE IF NOT EXISTS transactions (id TEXT PRIMARY KEY, kind TEXT NOT NULL, date TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', amount INTEGER NOT NULL, account_id TEXT, to_account_id TEXT, jar_id TEXT, to_jar_id TEXT, category_id TEXT, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS postings (tx_id TEXT NOT NULL, account_id TEXT NOT NULL, jar_id TEXT NOT NULL, amount INTEGER NOT NULL);
CREATE INDEX IF NOT EXISTS postings_acct ON postings (account_id, jar_id);
CREATE INDEX IF NOT EXISTS postings_jar ON postings (jar_id);
INSERT OR IGNORE INTO jars (id, name, type) VALUES ('unallocated', 'Unallocated Funds', 'system');
`);

export type Account = { id: string; name: string; balance: number };
export type Jar = { id: string; name: string; type: string; is_budget: number; balance: number; target: number | null; funded: number };
export type Part = { jar_id: string; name: string; amount: number };
export type Category = { id: string; name: string; budget: number | null; spent: number };
export type Tx = {
  id: string; kind: string; date: string; description: string; amount: number;
  account_name: string | null; to_account_name: string | null; jar_name: string | null; to_jar_name: string | null; category_name: string | null;
};

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
const one = <T,>(sql: string, p: (string | number | null)[] = []) => db.getFirstSync<T>(sql, p) ?? null;
const sumOf = (sql: string, p: (string | number | null)[] = []) => one<{ s: number }>(sql, p)?.s ?? 0;

function inTx(fn: () => void) {
  db.execSync('BEGIN');
  try {
    fn();
    db.execSync('COMMIT');
  } catch (e) {
    db.execSync('ROLLBACK');
    throw e;
  }
  notify();
}

function insertTx(t: {
  kind: string; date: string; description?: string; amount: number;
  accountId?: string; toAccountId?: string; jarId?: string; toJarId?: string; categoryId?: string | null;
}) {
  const id = newId();
  db.runSync(
    'INSERT INTO transactions (id, kind, date, description, amount, account_id, to_account_id, jar_id, to_jar_id, category_id) VALUES (?,?,?,?,?,?,?,?,?,?)',
    [id, t.kind, t.date, t.description ?? '', t.amount, t.accountId ?? null, t.toAccountId ?? null, t.jarId ?? null, t.toJarId ?? null, t.categoryId ?? null],
  );
  return id;
}

function post(txId: string, accountId: string, jarId: string, amount: number) {
  if (amount !== 0) db.runSync('INSERT INTO postings (tx_id, account_id, jar_id, amount) VALUES (?,?,?,?)', [txId, accountId, jarId, amount]);
}

const portionIn = (accountId: string, jarId: string) =>
  sumOf('SELECT COALESCE(SUM(amount),0) AS s FROM postings WHERE account_id = ? AND jar_id = ?', [accountId, jarId]);

// ---------- queries ----------

export const accounts = () =>
  db.getAllSync<Account>(`SELECT a.id, a.name,
    COALESCE((SELECT SUM(amount) FROM postings p WHERE p.account_id = a.id), 0) AS balance
    FROM accounts a ORDER BY a.rowid`);

export const jars = (month: string) =>
  db.getAllSync<Jar>(`SELECT j.id, j.name, j.type, j.is_budget,
    COALESCE((SELECT SUM(amount) FROM postings p WHERE p.jar_id = j.id), 0) AS balance,
    (SELECT t.amount FROM jar_targets t WHERE t.jar_id = j.id AND t.effective_month <= ? ORDER BY t.effective_month DESC LIMIT 1) AS target,
    COALESCE((SELECT SUM(p.amount) FROM postings p JOIN transactions x ON x.id = p.tx_id
      WHERE p.jar_id = j.id AND x.kind = 'income' AND substr(x.date, 1, 7) = ?), 0) AS funded
    FROM jars j ORDER BY j.rowid`, [month, month]);

export const portions = (accountId: string) =>
  db.getAllSync<Part>(`SELECT p.jar_id, j.name, SUM(p.amount) AS amount
    FROM postings p JOIN jars j ON j.id = p.jar_id
    WHERE p.account_id = ? GROUP BY p.jar_id HAVING amount <> 0 ORDER BY j.rowid`, [accountId]);

export const categories = (month: string) =>
  db.getAllSync<Category>(`SELECT c.id, c.name,
    (SELECT b.amount FROM category_budgets b WHERE b.category_id = c.id AND b.effective_month <= ? ORDER BY b.effective_month DESC LIMIT 1) AS budget,
    COALESCE((SELECT SUM(x.amount) FROM transactions x WHERE x.category_id = c.id AND x.kind = 'expense' AND x.deleted = 0 AND substr(x.date, 1, 7) = ?), 0) AS spent
    FROM categories c ORDER BY c.name`, [month, month]);

// Spending counts only for expenses charged to the budget JAR.
export const monthSpend = (month: string, jarId: string) =>
  sumOf(`SELECT COALESCE(SUM(amount),0) AS s FROM transactions WHERE kind = 'expense' AND deleted = 0 AND jar_id = ? AND substr(date,1,7) = ?`, [jarId, month]);

export const transactions = (month: string) =>
  db.getAllSync<Tx>(`SELECT t.id, t.kind, t.date, t.description, t.amount,
    a.name AS account_name, ta.name AS to_account_name, j.name AS jar_name, tj.name AS to_jar_name, c.name AS category_name
    FROM transactions t
    LEFT JOIN accounts a ON a.id = t.account_id
    LEFT JOIN accounts ta ON ta.id = t.to_account_id
    LEFT JOIN jars j ON j.id = t.jar_id
    LEFT JOIN jars tj ON tj.id = t.to_jar_id
    LEFT JOIN categories c ON c.id = t.category_id
    WHERE t.deleted = 0 AND substr(t.date, 1, 7) = ?
    ORDER BY t.date DESC, t.rowid DESC`, [month]);

// ---------- mutations (validated; throw Error with a user-facing message) ----------

export function createAccount(name: string, opening: number, date: string) {
  if (!name.trim()) throw new Error('Enter a name for the account.');
  inTx(() => {
    const accountId = newId();
    db.runSync('INSERT INTO accounts (id, name) VALUES (?, ?)', [accountId, name.trim()]);
    if (opening) {
      const t = insertTx({ kind: 'opening', date, description: 'Opening balance', amount: Math.abs(opening), accountId });
      post(t, accountId, UNALLOC, opening);
    }
  });
}

export function createJar(j: { name: string; type: 'rollover' | 'fixed'; target: number; isBudget: boolean; month: string }) {
  if (!j.name.trim()) throw new Error('Enter a name for the JAR.');
  inTx(() => {
    const id = newId();
    if (j.isBudget) db.runSync('UPDATE jars SET is_budget = 0');
    db.runSync('INSERT INTO jars (id, name, type, is_budget) VALUES (?,?,?,?)', [id, j.name.trim(), j.type, j.isBudget ? 1 : 0]);
    if (j.target) db.runSync('INSERT INTO jar_targets (jar_id, effective_month, amount) VALUES (?,?,?)', [id, j.month, j.target]);
  });
}

// Sets a category's budget from `month` onward. amount null removes the budget from that month on.
export function saveCategoryBudget(name: string, amount: number | null, month: string) {
  if (!name.trim()) throw new Error('Enter a category name.');
  inTx(() => {
    const existing = one<{ id: string }>('SELECT id FROM categories WHERE name = ? COLLATE NOCASE', [name.trim()]);
    const id = existing?.id ?? newId();
    if (!existing) db.runSync('INSERT INTO categories (id, name) VALUES (?, ?)', [id, name.trim()]);
    db.runSync('INSERT OR REPLACE INTO category_budgets (category_id, effective_month, amount) VALUES (?,?,?)', [id, month, amount]);
  });
}

export function addIncome(i: { date: string; description: string; accountId: string; amount: number; allocations: { jarId: string; amount: number }[] }) {
  if (i.amount <= 0) throw new Error('Enter an amount above zero.');
  const allocated = i.allocations.reduce((s, a) => s + a.amount, 0);
  if (allocated > i.amount) throw new Error('The JAR allocations add up to more than the income.');
  inTx(() => {
    const t = insertTx({ kind: 'income', date: i.date, description: i.description, amount: i.amount, accountId: i.accountId });
    i.allocations.forEach((a) => post(t, i.accountId, a.jarId, a.amount));
    post(t, i.accountId, UNALLOC, i.amount - allocated);
  });
}

export function addExpense(e: { date: string; description: string; accountId: string; jarId: string; categoryId: string | null; amount: number }) {
  if (e.amount <= 0) throw new Error('Enter an amount above zero.');
  inTx(() => {
    const t = insertTx({ kind: 'expense', date: e.date, description: e.description, amount: e.amount, accountId: e.accountId, jarId: e.jarId, categoryId: e.categoryId });
    post(t, e.accountId, e.jarId, -e.amount);
  });
}

export function addTransfer(x: { date: string; description: string; fromId: string; toId: string; jarId: string; amount: number }) {
  if (x.amount <= 0) throw new Error('Enter an amount above zero.');
  if (x.fromId === x.toId) throw new Error('Choose two different accounts.');
  if (portionIn(x.fromId, x.jarId) < x.amount) throw new Error('That JAR does not have enough in the source account.');
  inTx(() => {
    const t = insertTx({ kind: 'transfer', date: x.date, description: x.description, amount: x.amount, accountId: x.fromId, toAccountId: x.toId, jarId: x.jarId });
    post(t, x.fromId, x.jarId, -x.amount);
    post(t, x.toId, x.jarId, x.amount);
  });
}

export function addAllocation(x: { date: string; accountId: string; fromJar: string; toJar: string; amount: number }) {
  if (x.amount <= 0) throw new Error('Enter an amount above zero.');
  if (x.fromJar === x.toJar) throw new Error('Choose two different JARs.');
  if (portionIn(x.accountId, x.fromJar) < x.amount) throw new Error('That JAR does not have enough in this account.');
  inTx(() => {
    const t = insertTx({ kind: 'allocation', date: x.date, amount: x.amount, accountId: x.accountId, jarId: x.fromJar, toJarId: x.toJar });
    post(t, x.accountId, x.fromJar, -x.amount);
    post(t, x.accountId, x.toJar, x.amount);
  });
}

export function deleteTransaction(id: string) {
  inTx(() => {
    db.runSync('DELETE FROM postings WHERE tx_id = ?', [id]);
    db.runSync('UPDATE transactions SET deleted = 1 WHERE id = ?', [id]);
  });
}
