import * as SQLite from 'expo-sqlite';
import { notify } from './store';
import { thisMonth } from './money';
import { AccountColor, colorForIndex, DEFAULT_ACCOUNT_COLOR, isAccountColor, NEW_ITEM_COLOR } from './account-colors';

// Cash movements are transactions with account postings; Debt JAR-only changes use debt_postings.
// Keeping non-cash debt changes separate prevents expenses paid by another person from changing cash balances.
// Unallocated Funds is the JAR with id UNALLOC.
// Credit card purchases have no postings until the card is paid. Paid charges point to their card payment.
export const db = SQLite.openDatabaseSync('household.db');
export const UNALLOC = 'unallocated';
const INITIAL_BUDGET_JAR_ID = 'monthly-expenses';
const INITIAL_EMERGENCY_JAR_ID = 'emergency-funds';
const INITIAL_CATEGORIES = ['Electricity', 'Gas', 'Grocery', 'Internet', 'Water', 'Others'];

function seedInitialCategory(name: string) {
  const id = `initial-category-${name.toLowerCase()}`;
  if (hasColumn('categories', 'sort_order')) {
    const sortOrder = db.getFirstSync<{ next: number }>(
      'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM categories',
    )?.next ?? 0;
    db.runSync(
      `INSERT INTO categories (id, name, sort_order)
       SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM categories WHERE name = ? COLLATE NOCASE)`,
      [id, name, sortOrder, name],
    );
    return;
  }
  db.runSync(
    `INSERT INTO categories (id, name)
     SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM categories WHERE name = ? COLLATE NOCASE)`,
    [id, name, name],
  );
}

function seedInitialEmergencyJar() {
  db.runSync(
    'INSERT OR IGNORE INTO jars (id, name, type) VALUES (?, ?, ?)',
    [INITIAL_EMERGENCY_JAR_ID, 'Emergency Funds', 'rollover'],
  );
}

function seedInitialBudgetData() {
  const hasUserJar = db.getFirstSync<{ id: string }>(
    'SELECT id FROM jars WHERE id <> ? LIMIT 1',
    [UNALLOC],
  );
  if (!hasUserJar) {
    db.runSync(
      'INSERT OR IGNORE INTO jars (id, name, type, is_budget) VALUES (?, ?, ?, 1)',
      [INITIAL_BUDGET_JAR_ID, 'Monthly Expenses', 'rollover'],
    );
  }

  const categoryCount = db.getFirstSync<{ count: number }>(
    'SELECT COUNT(*) AS count FROM categories',
  )?.count ?? 0;
  if (categoryCount === 0) {
    INITIAL_CATEGORIES.forEach((name) => {
      seedInitialCategory(name);
    });
  }
  seedInitialEmergencyJar();
}

db.execSync(`
PRAGMA journal_mode = WAL;
CREATE TABLE IF NOT EXISTS accounts (id TEXT PRIMARY KEY, name TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS jars (id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, is_budget INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS jar_targets (jar_id TEXT NOT NULL, effective_month TEXT NOT NULL, amount INTEGER NOT NULL, cleared INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (jar_id, effective_month));
CREATE TABLE IF NOT EXISTS jar_archive (jar_id TEXT NOT NULL, effective_month TEXT NOT NULL, archived INTEGER NOT NULL, PRIMARY KEY (jar_id, effective_month));
CREATE TABLE IF NOT EXISTS categories (id TEXT PRIMARY KEY, name TEXT NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS category_budgets (category_id TEXT NOT NULL, effective_month TEXT NOT NULL, amount INTEGER, PRIMARY KEY (category_id, effective_month));
CREATE TABLE IF NOT EXISTS cards (id TEXT PRIMARY KEY, name TEXT NOT NULL, due_day INTEGER NOT NULL, sort_order INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS transactions (id TEXT PRIMARY KEY, kind TEXT NOT NULL, date TEXT NOT NULL, description TEXT NOT NULL DEFAULT '', amount INTEGER NOT NULL, account_id TEXT, to_account_id TEXT, jar_id TEXT, to_jar_id TEXT, category_id TEXT, deleted INTEGER NOT NULL DEFAULT 0);
CREATE TABLE IF NOT EXISTS postings (tx_id TEXT NOT NULL, account_id TEXT NOT NULL, jar_id TEXT NOT NULL, amount INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE INDEX IF NOT EXISTS postings_acct ON postings (account_id, jar_id);
CREATE INDEX IF NOT EXISTS postings_jar ON postings (jar_id);
INSERT OR IGNORE INTO jars (id, name, type) VALUES ('unallocated', 'Unallocated Funds', 'system');
`);

db.execSync(`
CREATE TABLE IF NOT EXISTS schema_migrations (
  version INTEGER PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
`);

const hasColumn = (table: string, column: string) =>
  db.getAllSync<{ name: string }>(`PRAGMA table_info(${table})`).some((item) => item.name === column);

const migrations: { version: number; up: () => void }[] = [
  {
    version: 1,
    up: () => {
      if (!hasColumn('transactions', 'card_id')) db.execSync('ALTER TABLE transactions ADD COLUMN card_id TEXT');
      if (!hasColumn('transactions', 'paid_tx_id')) db.execSync('ALTER TABLE transactions ADD COLUMN paid_tx_id TEXT');
      if (!hasColumn('jar_targets', 'cleared')) {
        db.execSync('ALTER TABLE jar_targets ADD COLUMN cleared INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasColumn('accounts', 'sort_order')) {
        db.execSync('ALTER TABLE accounts ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0');
      }
      if (!hasColumn('cards', 'sort_order')) {
        db.execSync('ALTER TABLE cards ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0');
      }
    },
  },
  {
    version: 2,
    up: () => {
      if (!hasColumn('jars', 'is_debt')) {
        db.execSync('ALTER TABLE jars ADD COLUMN is_debt INTEGER NOT NULL DEFAULT 0');
      }
      db.execSync(`
        CREATE UNIQUE INDEX IF NOT EXISTS jars_debt_name_unique
        ON jars(name COLLATE NOCASE) WHERE is_debt = 1
      `);
    },
  },
  {
    version: 3,
    up: () => {
      if (!hasColumn('transactions', 'debt_jar_id')) {
        db.execSync('ALTER TABLE transactions ADD COLUMN debt_jar_id TEXT');
      }
      if (!hasColumn('transactions', 'paid_by_person')) {
        db.execSync('ALTER TABLE transactions ADD COLUMN paid_by_person INTEGER NOT NULL DEFAULT 0');
      }
      db.execSync(`
        CREATE TABLE IF NOT EXISTS debt_postings (
          tx_id TEXT NOT NULL,
          jar_id TEXT NOT NULL,
          amount INTEGER NOT NULL
        );
        CREATE INDEX IF NOT EXISTS debt_postings_jar ON debt_postings (jar_id);
        CREATE INDEX IF NOT EXISTS debt_postings_tx ON debt_postings (tx_id);
      `);
    },
  },
  {
    version: 4,
    up: seedInitialBudgetData,
  },
  {
    version: 5,
    up: () => {
      if (!hasColumn('transactions', 'debt_paid_tx_id')) {
        db.execSync('ALTER TABLE transactions ADD COLUMN debt_paid_tx_id TEXT');
      }
      db.execSync('CREATE INDEX IF NOT EXISTS transactions_debt_paid ON transactions (debt_paid_tx_id)');
    },
  },
  {
    version: 6,
    up: seedInitialEmergencyJar,
  },
  {
    version: 7,
    up: () => seedInitialCategory('Internet'),
  },
  {
    version: 8,
    up: () => {
      if (!hasColumn('categories', 'sort_order')) {
        db.execSync('ALTER TABLE categories ADD COLUMN sort_order INTEGER NOT NULL DEFAULT 0');
      }
      db.getAllSync<{ id: string }>('SELECT id FROM categories ORDER BY name COLLATE NOCASE, rowid')
        .forEach(({ id }, sortOrder) => {
          db.runSync('UPDATE categories SET sort_order = ? WHERE id = ?', [sortOrder, id]);
        });
    },
  },
  {
    version: 9,
    up: () => {
      db.execSync(`
        CREATE TABLE IF NOT EXISTS quick_entry_rules (
          keyword TEXT PRIMARY KEY COLLATE NOCASE,
          category_id TEXT NOT NULL
        );
      `);
    },
  },
  {
    version: 10,
    up: () => {
      if (!hasColumn('accounts', 'color')) {
        db.execSync(`ALTER TABLE accounts ADD COLUMN color TEXT NOT NULL DEFAULT '${DEFAULT_ACCOUNT_COLOR}'`);
      }
      if (!hasColumn('cards', 'color')) {
        db.execSync(`ALTER TABLE cards ADD COLUMN color TEXT NOT NULL DEFAULT '${DEFAULT_ACCOUNT_COLOR}'`);
      }
      // Give existing accounts and cards different colors so the tab doesn't look uniform.
      db.getAllSync<{ id: string }>('SELECT id FROM accounts ORDER BY sort_order, rowid')
        .forEach(({ id }, index) => db.runSync('UPDATE accounts SET color = ? WHERE id = ?', [colorForIndex(index), id]));
      db.getAllSync<{ id: string }>('SELECT id FROM cards ORDER BY sort_order, rowid')
        .forEach(({ id }, index) => db.runSync('UPDATE cards SET color = ? WHERE id = ?', [colorForIndex(index), id]));
    },
  },
  {
    version: 11,
    up: () => {
      // Rows that still hold a color from the earlier palette move onto the bank palette.
      for (const table of ['accounts', 'cards'] as const) {
        db.getAllSync<{ id: string; color: string }>(`SELECT id, color FROM ${table} ORDER BY sort_order, rowid`)
          .forEach(({ id, color }, index) => {
            if (!isAccountColor(color)) db.runSync(`UPDATE ${table} SET color = ? WHERE id = ?`, [colorForIndex(index), id]);
          });
      }
    },
  },
];

const appliedVersion = db.getFirstSync<{ version: number | null }>(
  'SELECT MAX(version) AS version FROM schema_migrations',
)?.version ?? 0;
for (const migration of migrations) {
  if (migration.version <= appliedVersion) continue;
  db.execSync('BEGIN IMMEDIATE');
  try {
    migration.up();
    db.runSync('INSERT INTO schema_migrations (version) VALUES (?)', [migration.version]);
    db.execSync('COMMIT');
  } catch (error) {
    db.execSync('ROLLBACK');
    throw error;
  }
}

export type Account = { id: string; name: string; balance: number; color: AccountColor };
export type Jar = { id: string; name: string; type: string; is_budget: number; is_debt: number; is_archived: number; balance: number; target: number | null; funded: number };
export type Part = { jar_id: string; name: string; amount: number; is_debt: number };
export type Category = { id: string; name: string; budget: number | null; spent: number };
export type Card = { id: string; name: string; due_day: number; unpaid: number; color: AccountColor };
export type Charge = { id: string; date: string; description: string; amount: number; jar_id: string; jar_name: string; debt_jar_id: string | null };
export type DebtTransaction = {
  id: string; date: string; description: string; amount: number; direction: 'sent' | 'received';
};
export type DebtPerson = {
  id: string; name: string; balance: number; unpaid_card_charges: number;
  unpaid_debt_transactions: number; is_archived: number;
};
export type DebtTotals = { owed_to_you: number; you_owe: number };
export type DebtHistoryEntry = {
  id: string;
  kind: string;
  date: string;
  description: string;
  amount: number;
  balance_change: number;
  unpaid_card_charge: number;
  unpaid_debt_transaction: number;
  paid_debt_transaction: number;
  paid_card_charge: number;
  account_name: string | null;
  card_name: string | null;
};
export type Tx = {
  id: string; kind: string; date: string; description: string; amount: number; jar_id: string | null;
  paid_by_person: number;
  account_name: string | null; card_name: string | null; to_account_name: string | null; jar_name: string | null;
  to_jar_id: string | null; to_jar_name: string | null;
  category_name: string | null; debt_person_name: string | null; unpaid_card_charge: number;
  unpaid_debt_transaction: number; paid_debt_transaction: number;
};
export type TxDetail = {
  id: string; kind: string; date: string; description: string; amount: number;
  account_id: string | null; to_account_id: string | null; card_id: string | null;
  jar_id: string | null; to_jar_id: string | null; category_id: string | null;
  debt_jar_id: string | null; paid_by_person: number;
  allocations: { jar_id: string; amount: number }[];
};
export type TransactionSuggestion = TxDetail & {
  account_name: string | null; card_name: string | null; jar_name: string | null;
  category_name: string | null; debt_person_name: string | null;
};
export type ExpenseInput = {
  date: string; description: string; amount: number; jarId: string; categoryId: string | null;
  accountId: string | null; cardId: string | null; debtJarId?: string | null; paidByPerson?: boolean;
};
export type IncomeInput = {
  date: string; description: string; accountId: string; amount: number; allocations: { jarId: string; amount: number }[];
};

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
const one = <T,>(sql: string, p: (string | number | null)[] = []) => db.getFirstSync<T>(sql, p) ?? null;
const sumOf = (sql: string, p: (string | number | null)[] = []) => one<{ s: number }>(sql, p)?.s ?? 0;

export function getSetting(key: string): string | null {
  return one<{ value: string }>('SELECT value FROM app_settings WHERE key = ?', [key])?.value ?? null;
}

export function setSetting(key: string, value: string) {
  db.runSync(
    'INSERT INTO app_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
    [key, value],
  );
}

export function resetData() {
  db.execSync('BEGIN IMMEDIATE');
  try {
    ['tx_history', 'debt_postings', 'postings', 'transactions', 'category_budgets', 'jar_targets', 'quick_entry_rules',
      'jar_archive', 'cards', 'categories', 'accounts', 'jars'].forEach((table) => {
      db.execSync(`DELETE FROM ${table}`);
    });
    db.runSync("INSERT INTO jars (id, name, type) VALUES (?, ?, ?)", [UNALLOC, 'Unallocated Funds', 'system']);
    seedInitialBudgetData();
    db.execSync('COMMIT');
  } catch (error) {
    db.execSync('ROLLBACK');
    throw error;
  }
  notify();
}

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
  accountId?: string | null; toAccountId?: string | null; jarId?: string | null; toJarId?: string | null;
  categoryId?: string | null; cardId?: string | null; debtJarId?: string | null; paidByPerson?: boolean;
}) {
  const id = newId();
  db.runSync(
    `INSERT INTO transactions
      (id, kind, date, description, amount, account_id, to_account_id, jar_id, to_jar_id, category_id, card_id, debt_jar_id, paid_by_person)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [
      id, t.kind, t.date, t.description ?? '', t.amount, t.accountId ?? null, t.toAccountId ?? null,
      t.jarId ?? null, t.toJarId ?? null, t.categoryId ?? null, t.cardId ?? null, t.debtJarId ?? null,
      t.paidByPerson ? 1 : 0,
    ],
  );
  return id;
}

function post(txId: string, accountId: string, jarId: string, amount: number) {
  if (amount !== 0) db.runSync('INSERT INTO postings (tx_id, account_id, jar_id, amount) VALUES (?,?,?,?)', [txId, accountId, jarId, amount]);
}

function postDebt(txId: string, jarId: string, amount: number) {
  if (amount !== 0) db.runSync('INSERT INTO debt_postings (tx_id, jar_id, amount) VALUES (?,?,?)', [txId, jarId, amount]);
}

// A paid card charge is locked until its card payment is deleted.
function assertUnpaid(id: string) {
  const row = one<{ kind: string; cardPayment: string | null; debtPayment: string | null }>(
    'SELECT kind, paid_tx_id AS cardPayment, debt_paid_tx_id AS debtPayment FROM transactions WHERE id = ?',
    [id],
  );
  if (row?.cardPayment) throw new Error('This charge is already paid. Delete the card payment to change it.');
  if (row?.debtPayment) throw new Error('This debt transaction is already paid. Delete the debt payment to change it.');
  if (row?.kind === 'card_payment' && one<{ id: string }>(
    'SELECT id FROM transactions WHERE paid_tx_id = ? AND debt_paid_tx_id IS NOT NULL AND deleted = 0 LIMIT 1',
    [id],
  )) {
    throw new Error('Delete the debt payment first to unlock the card charges.');
  }
}

function assertDebtTransactionEditable(id: string) {
  const debtJars = db.getAllSync<{ id: string }>(`SELECT DISTINCT j.id
    FROM jars j
    WHERE j.is_debt = 1 AND (
      EXISTS (SELECT 1 FROM transactions t WHERE t.id = ? AND (t.jar_id = j.id OR t.debt_jar_id = j.id))
      OR EXISTS (SELECT 1 FROM postings p WHERE p.tx_id = ? AND p.jar_id = j.id)
      OR EXISTS (SELECT 1 FROM debt_postings dp WHERE dp.tx_id = ? AND dp.jar_id = j.id)
    )`, [id, id, id]);
  for (const jar of debtJars) {
    const archived = one<{ archived: number }>(
      `SELECT archived FROM jar_archive
       WHERE jar_id = ? AND effective_month <= ? ORDER BY effective_month DESC LIMIT 1`,
      [jar.id, thisMonth()],
    )?.archived ?? 0;
    if (archived === 1) throw new Error('Restore this person before editing or deleting their transactions.');
  }
}

// ---------- queries ----------

export const accounts = () =>
  db.getAllSync<Account>(`SELECT a.id, a.name, a.color,
    COALESCE((SELECT SUM(amount) FROM postings p WHERE p.account_id = a.id), 0) AS balance
    FROM accounts a ORDER BY a.sort_order, a.rowid`);

export const jars = (month: string, includeArchived = false) =>
  db.getAllSync<Jar>(`SELECT j.id, j.name, j.type, j.is_budget, j.is_debt,
    COALESCE((SELECT s.archived FROM jar_archive s WHERE s.jar_id = j.id AND s.effective_month <= ? ORDER BY s.effective_month DESC LIMIT 1), 0) AS is_archived,
    COALESCE((SELECT SUM(amount) FROM postings p WHERE p.jar_id = j.id), 0)
      + COALESCE((SELECT SUM(amount) FROM debt_postings dp WHERE dp.jar_id = j.id), 0) AS balance,
    (SELECT CASE WHEN t.cleared = 1 THEN NULL ELSE t.amount END FROM jar_targets t WHERE t.jar_id = j.id AND t.effective_month <= ? ORDER BY t.effective_month DESC LIMIT 1) AS target,
    COALESCE((SELECT SUM(p.amount) FROM postings p JOIN transactions x ON x.id = p.tx_id
      WHERE p.jar_id = j.id AND (x.kind = 'income' OR (x.kind = 'allocation' AND x.to_jar_id = j.id))
        AND substr(x.date, 1, 7) = ?), 0) AS funded
    FROM jars j
    WHERE (? = 1 OR COALESCE((SELECT s.archived FROM jar_archive s WHERE s.jar_id = j.id AND s.effective_month <= ? ORDER BY s.effective_month DESC LIMIT 1), 0) = 0)
    ORDER BY j.rowid`, [month, month, month, includeArchived ? 1 : 0, month]);

export const debtPeople = (month: string, includeArchived = false) =>
  db.getAllSync<DebtPerson>(`SELECT j.id, j.name,
    COALESCE((SELECT SUM(p.amount) FROM postings p WHERE p.jar_id = j.id), 0)
      + COALESCE((SELECT SUM(dp.amount) FROM debt_postings dp WHERE dp.jar_id = j.id), 0) AS balance,
    COALESCE((SELECT SUM(t.amount) FROM transactions t
      WHERE (t.jar_id = j.id OR t.debt_jar_id = j.id) AND t.kind = 'expense' AND t.card_id IS NOT NULL
        AND t.paid_tx_id IS NULL AND t.deleted = 0), 0) AS unpaid_card_charges,
    (SELECT COUNT(*) FROM transactions t
      WHERE t.debt_jar_id = j.id AND t.kind = 'expense'
        AND t.debt_paid_tx_id IS NULL AND t.deleted = 0
        AND (t.paid_by_person = 1 OR t.account_id IS NOT NULL OR (t.card_id IS NOT NULL AND t.paid_tx_id IS NOT NULL))) AS unpaid_debt_transactions,
    COALESCE((SELECT s.archived FROM jar_archive s
      WHERE s.jar_id = j.id AND s.effective_month <= ? ORDER BY s.effective_month DESC LIMIT 1), 0) AS is_archived
    FROM jars j
    WHERE j.is_debt = 1
      AND (? = 1 OR COALESCE((SELECT s.archived FROM jar_archive s
        WHERE s.jar_id = j.id AND s.effective_month <= ? ORDER BY s.effective_month DESC LIMIT 1), 0) = 0)
    ORDER BY j.name COLLATE NOCASE`, [month, includeArchived ? 1 : 0, month]);

export const debtTotals = () =>
  db.getFirstSync<DebtTotals>(`SELECT
    COALESCE(SUM(CASE WHEN balance < 0 THEN -balance ELSE 0 END), 0) AS owed_to_you,
    COALESCE(SUM(CASE WHEN balance > 0 THEN balance ELSE 0 END), 0) AS you_owe
    FROM (
      SELECT COALESCE((SELECT SUM(p.amount) FROM postings p WHERE p.jar_id = j.id), 0)
        + COALESCE((SELECT SUM(dp.amount) FROM debt_postings dp WHERE dp.jar_id = j.id), 0) AS balance
      FROM jars j
      WHERE j.is_debt = 1
    )`) ?? { owed_to_you: 0, you_owe: 0 };

export const portions = (accountId: string) =>
  db.getAllSync<Part>(`SELECT p.jar_id, j.name, j.is_debt, SUM(p.amount) AS amount
    FROM postings p JOIN jars j ON j.id = p.jar_id
    WHERE p.account_id = ? GROUP BY p.jar_id HAVING amount <> 0 ORDER BY j.rowid`, [accountId]);

export const accountPortions = (jarId: string) =>
  db.getAllSync<{ account_id: string; name: string; amount: number }>(`SELECT p.account_id, a.name, SUM(p.amount) AS amount
    FROM postings p JOIN accounts a ON a.id = p.account_id
    WHERE p.jar_id = ? GROUP BY p.account_id HAVING amount <> 0 ORDER BY a.rowid`, [jarId]);

export const categories = (month: string, jarId?: string | null) => {
  const jarFilter = jarId === undefined ? '' : 'AND x.jar_id = ?';
  return db.getAllSync<Category>(`SELECT c.id, c.name,
    (SELECT b.amount FROM category_budgets b WHERE b.category_id = c.id AND b.effective_month <= ? ORDER BY b.effective_month DESC LIMIT 1) AS budget,
    COALESCE((SELECT SUM(x.amount) FROM transactions x WHERE x.category_id = c.id AND x.kind = 'expense' AND x.deleted = 0 AND substr(x.date, 1, 7) = ? ${jarFilter}), 0) AS spent
    FROM categories c ORDER BY c.sort_order, c.rowid`, jarId === undefined ? [month, month] : [month, month, jarId]);
};

// Spending counts only for expenses charged to the budget JAR, on their purchase date (card or account).
export const monthSpend = (month: string, jarId: string) =>
  sumOf(`SELECT COALESCE(SUM(amount),0) AS s FROM transactions WHERE kind = 'expense' AND deleted = 0 AND jar_id = ? AND substr(date,1,7) = ?`, [jarId, month]);

export const cards = () =>
  db.getAllSync<Card>(`SELECT c.id, c.name, c.due_day, c.color,
    COALESCE((SELECT SUM(x.amount) FROM transactions x WHERE x.card_id = c.id AND x.kind = 'expense' AND x.paid_tx_id IS NULL AND x.deleted = 0), 0) AS unpaid
    FROM cards c ORDER BY c.sort_order, c.rowid`);

export const unpaidCharges = (cardId: string) =>
  db.getAllSync<Charge>(`SELECT x.id, x.date, x.description, x.amount, x.jar_id, x.debt_jar_id,
    COALESCE(j.name, 'Unallocated Funds') AS jar_name
    FROM transactions x LEFT JOIN jars j ON j.id = x.jar_id
    WHERE x.card_id = ? AND x.kind = 'expense' AND x.paid_tx_id IS NULL AND x.deleted = 0
    ORDER BY x.date, x.rowid`, [cardId]);

export const unpaidDebtTransactions = (debtJarId: string) =>
  db.getAllSync<DebtTransaction>(`SELECT x.id, x.date, x.description, x.amount,
      CASE WHEN x.paid_by_person = 1 THEN 'sent' ELSE 'received' END AS direction
    FROM transactions x
    WHERE x.debt_jar_id = ? AND x.kind = 'expense'
      AND x.debt_paid_tx_id IS NULL AND x.deleted = 0
      AND (x.paid_by_person = 1 OR x.account_id IS NOT NULL OR (x.card_id IS NOT NULL AND x.paid_tx_id IS NOT NULL))
    ORDER BY x.date, x.rowid`, [debtJarId]);

export function getTransaction(id: string): TxDetail | null {
  const t = one<Omit<TxDetail, 'allocations'>>(
    `SELECT id, kind, date, description, amount, account_id, to_account_id, card_id, jar_id, to_jar_id,
       category_id, debt_jar_id, paid_by_person
     FROM transactions WHERE id = ? AND deleted = 0`,
    [id],
  );
  if (!t) return null;
  const allocations = t.kind === 'income'
    ? db.getAllSync<{ jar_id: string; amount: number }>('SELECT jar_id, amount FROM postings WHERE tx_id = ? AND jar_id <> ?', [id, UNALLOC])
    : [];
  return { ...t, allocations };
}

export function transactionSuggestions(kind: 'income' | 'expense', description: string, excludeId?: string): TransactionSuggestion[] {
  const search = description.trim();
  if (search.length < 2) return [];
  const rows = db.getAllSync<Omit<TransactionSuggestion, 'allocations'>>(
    `SELECT t.id, t.kind, t.date, t.description, t.amount, t.account_id, t.to_account_id, t.card_id,
      t.jar_id, t.to_jar_id, t.category_id, t.debt_jar_id, t.paid_by_person,
      a.name AS account_name, cr.name AS card_name, j.name AS jar_name,
      c.name AS category_name, d.name AS debt_person_name
     FROM transactions t
     LEFT JOIN accounts a ON a.id = t.account_id
     LEFT JOIN cards cr ON cr.id = t.card_id
     LEFT JOIN jars j ON j.id = t.jar_id
     LEFT JOIN categories c ON c.id = t.category_id
     LEFT JOIN jars d ON d.id = t.debt_jar_id
     WHERE t.kind = ? AND t.deleted = 0 AND t.description LIKE ? COLLATE NOCASE
       ${excludeId ? 'AND t.id <> ?' : ''}
     ORDER BY t.date DESC, t.rowid DESC LIMIT 5`,
    excludeId ? [kind, `%${search}%`, excludeId] : [kind, `%${search}%`],
  );
  return rows.map((row) => ({
    ...row,
    allocations: kind === 'income'
      ? db.getAllSync<{ jar_id: string; amount: number }>(
        'SELECT jar_id, amount FROM postings WHERE tx_id = ? AND jar_id <> ?',
        [row.id, UNALLOC],
      )
      : [],
  }));
}

const queryTransactions = (month?: string, jarId?: string, accountId?: string) => {
  const filters = ['t.deleted = 0'];
  const params: string[] = [];
  if (month !== undefined) {
    filters.push('substr(t.date, 1, 7) = ?');
    params.push(month);
  }
  const jarFilter = jarId === undefined
    ? ''
    : `AND (
      t.kind <> 'card_payment' AND (
      t.jar_id = ? OR t.to_jar_id = ?
      OR EXISTS (SELECT 1 FROM postings p WHERE p.tx_id = t.id AND p.jar_id = ?)
      OR t.debt_jar_id = ?
      OR EXISTS (SELECT 1 FROM debt_postings dp WHERE dp.tx_id = t.id AND dp.jar_id = ?)
      )
    )`;
  if (jarId !== undefined) params.push(jarId, jarId, jarId, jarId, jarId);
  const accountFilter = accountId === undefined
    ? ''
    : `AND (
      t.account_id = ? OR t.to_account_id = ?
      OR EXISTS (SELECT 1 FROM postings p WHERE p.tx_id = t.id AND p.account_id = ?)
    )`;
  if (accountId !== undefined) params.push(accountId, accountId, accountId);
  return db.getAllSync<Tx>(`SELECT t.id, t.kind, t.date, t.description, t.amount, t.jar_id, t.to_jar_id,
    t.paid_by_person,
    a.name AS account_name, cr.name AS card_name, ta.name AS to_account_name, j.name AS jar_name,
    tj.name AS to_jar_name, c.name AS category_name,
    CASE WHEN t.kind = 'expense' AND t.card_id IS NOT NULL AND t.paid_tx_id IS NULL
      THEN 1 ELSE 0 END AS unpaid_card_charge,
    CASE WHEN t.kind = 'expense' AND t.debt_jar_id IS NOT NULL
      AND t.debt_paid_tx_id IS NULL THEN 1 ELSE 0 END AS unpaid_debt_transaction,
    CASE WHEN t.kind = 'expense' AND t.debt_jar_id IS NOT NULL
      AND t.debt_paid_tx_id IS NOT NULL THEN 1 ELSE 0 END AS paid_debt_transaction,
    COALESCE(d.name, (SELECT GROUP_CONCAT(DISTINCT j2.name) FROM debt_postings dp JOIN jars j2 ON j2.id = dp.jar_id
      WHERE dp.tx_id = t.id)) AS debt_person_name
    FROM transactions t
    LEFT JOIN accounts a ON a.id = t.account_id
    LEFT JOIN cards cr ON cr.id = t.card_id
    LEFT JOIN accounts ta ON ta.id = t.to_account_id
    LEFT JOIN jars j ON j.id = t.jar_id
    LEFT JOIN jars tj ON tj.id = t.to_jar_id
    LEFT JOIN categories c ON c.id = t.category_id
    LEFT JOIN jars d ON d.id = t.debt_jar_id
    WHERE ${filters.join(' AND ')} ${jarFilter} ${accountFilter}
    ORDER BY t.date DESC, t.rowid DESC`, params);
};

export const transactions = (month: string) => queryTransactions(month);
export const transactionsForJar = (month: string, jarId: string) => queryTransactions(month, jarId);
export const transactionsForAccount = (accountId: string) => queryTransactions(undefined, undefined, accountId);

export function debtHistory(jarId: string) {
  if (!one<{ id: string }>('SELECT id FROM jars WHERE id = ? AND is_debt = 1', [jarId])) {
    throw new Error('This person no longer exists.');
  }
  return db.getAllSync<DebtHistoryEntry>(`SELECT t.id, t.kind, t.date, t.description,
    CASE
      WHEN t.kind IN ('income', 'card_payment', 'debt_payment_out', 'debt_payment_in') THEN ABS(
        COALESCE((SELECT SUM(dp.amount) FROM debt_postings dp WHERE dp.tx_id = t.id AND dp.jar_id = ?), 0)
        + COALESCE((SELECT SUM(p.amount) FROM postings p WHERE p.tx_id = t.id AND p.jar_id = ?), 0)
      )
      ELSE t.amount
    END AS amount,
    CASE WHEN t.kind = 'expense' AND t.card_id IS NOT NULL AND t.debt_jar_id = ? AND t.paid_tx_id IS NULL THEN 0
      ELSE COALESCE((SELECT SUM(dp.amount) FROM debt_postings dp WHERE dp.tx_id = t.id AND dp.jar_id = ?), 0)
        + COALESCE((SELECT SUM(p.amount) FROM postings p WHERE p.tx_id = t.id AND p.jar_id = ?), 0)
      END AS balance_change,
    CASE WHEN t.kind = 'expense' AND t.card_id IS NOT NULL AND (t.jar_id = ? OR t.debt_jar_id = ?) AND t.paid_tx_id IS NULL
      THEN t.amount ELSE 0 END AS unpaid_card_charge,
    CASE WHEN t.kind = 'expense' AND t.card_id IS NOT NULL AND (t.jar_id = ? OR t.debt_jar_id = ?) AND t.paid_tx_id IS NOT NULL
      THEN 1 ELSE 0 END AS paid_card_charge,
    CASE WHEN t.kind = 'expense' AND t.debt_jar_id = ?
      AND t.debt_paid_tx_id IS NULL THEN 1 ELSE 0 END AS unpaid_debt_transaction,
    CASE WHEN t.kind = 'expense' AND t.debt_jar_id = ?
      AND t.debt_paid_tx_id IS NOT NULL THEN 1 ELSE 0 END AS paid_debt_transaction,
    a.name AS account_name, c.name AS card_name
    FROM transactions t
    LEFT JOIN accounts a ON a.id = t.account_id
    LEFT JOIN cards c ON c.id = t.card_id
    WHERE t.deleted = 0 AND (
      t.jar_id = ? OR t.debt_jar_id = ?
      OR EXISTS (SELECT 1 FROM postings p WHERE p.tx_id = t.id AND p.jar_id = ?)
      OR EXISTS (SELECT 1 FROM debt_postings dp WHERE dp.tx_id = t.id AND dp.jar_id = ?)
    )
    ORDER BY t.date DESC, t.rowid DESC`,
  [jarId, jarId, jarId, jarId, jarId, jarId, jarId, jarId, jarId, jarId, jarId, jarId, jarId, jarId, jarId]);
}

// ---------- mutations (validated; throw Error with a user-facing message) ----------

export function createAccount(name: string, opening: number, date: string, color: AccountColor = NEW_ITEM_COLOR) {
  if (!name.trim()) throw new Error('Enter a name for the account.');
  if (!isAccountColor(color)) throw new Error('Choose a color from the list.');
  inTx(() => {
    const accountId = newId();
    const sortOrder = one<{ next: number }>('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM accounts')?.next ?? 0;
    db.runSync('INSERT INTO accounts (id, name, sort_order, color) VALUES (?, ?, ?, ?)',
      [accountId, name.trim(), sortOrder, color]);
    if (opening) {
      const t = insertTx({ kind: 'opening', date, description: 'Opening balance', amount: Math.abs(opening), accountId });
      post(t, accountId, UNALLOC, opening);
    }
  });
}

export function updateAccountNames(updates: { id: string; name: string }[]) {
  for (const update of updates) {
    if (!update.name.trim()) throw new Error('Enter a name for each account.');
    if (!one<{ id: string }>('SELECT id FROM accounts WHERE id = ?', [update.id])) {
      throw new Error('An account no longer exists.');
    }
  }
  if (new Set(updates.map((update) => update.id)).size !== updates.length) {
    throw new Error('An account was included more than once.');
  }
  if (updates.length === 0) return;
  inTx(() => {
    updates.forEach(({ id, name }) => {
      db.runSync('UPDATE accounts SET name = ? WHERE id = ?', [name.trim(), id]);
    });
  });
}

export function setAccountColor(accountId: string, color: string) {
  if (!isAccountColor(color)) throw new Error('Choose a color from the list.');
  if (!one<{ id: string }>('SELECT id FROM accounts WHERE id = ?', [accountId])) {
    throw new Error('An account no longer exists.');
  }
  inTx(() => {
    db.runSync('UPDATE accounts SET color = ? WHERE id = ?', [color, accountId]);
  });
}

export function setCardColor(cardId: string, color: string) {
  if (!isAccountColor(color)) throw new Error('Choose a color from the list.');
  if (!one<{ id: string }>('SELECT id FROM cards WHERE id = ?', [cardId])) {
    throw new Error('A credit card no longer exists.');
  }
  inTx(() => {
    db.runSync('UPDATE cards SET color = ? WHERE id = ?', [color, cardId]);
  });
}

export function reorderAccounts(orderedIds: string[]) {
  const currentIds = accounts().map((account) => account.id);
  if (
    orderedIds.length !== currentIds.length
    || new Set(orderedIds).size !== currentIds.length
    || orderedIds.some((id) => !currentIds.includes(id))
  ) {
    throw new Error('The account order changed. Refresh and try again.');
  }
  if (orderedIds.every((id, index) => id === currentIds[index])) return;
  inTx(() => {
    orderedIds.forEach((id, sortOrder) => {
      db.runSync('UPDATE accounts SET sort_order = ? WHERE id = ?', [sortOrder, id]);
    });
  });
}

export function reorderCards(orderedIds: string[]) {
  const currentIds = cards().map((card) => card.id);
  if (
    orderedIds.length !== currentIds.length
    || new Set(orderedIds).size !== currentIds.length
    || orderedIds.some((id) => !currentIds.includes(id))
  ) {
    throw new Error('The credit card order changed. Refresh and try again.');
  }
  if (orderedIds.every((id, index) => id === currentIds[index])) return;
  inTx(() => {
    orderedIds.forEach((id, sortOrder) => {
      db.runSync('UPDATE cards SET sort_order = ? WHERE id = ?', [sortOrder, id]);
    });
  });
}

export function reorderCategories(orderedIds: string[]) {
  const currentIds = db.getAllSync<{ id: string }>(
    'SELECT id FROM categories ORDER BY sort_order, rowid',
  ).map((category) => category.id);
  if (
    orderedIds.length !== currentIds.length
    || new Set(orderedIds).size !== currentIds.length
    || orderedIds.some((id) => !currentIds.includes(id))
  ) {
    throw new Error('The category order changed. Refresh and try again.');
  }
  if (orderedIds.every((id, index) => id === currentIds[index])) return;
  inTx(() => {
    orderedIds.forEach((id, sortOrder) => {
      db.runSync('UPDATE categories SET sort_order = ? WHERE id = ?', [sortOrder, id]);
    });
  });
}

export function updateCardDetails(updates: { id: string; name: string; dueDay: number }[]) {
  for (const update of updates) {
    if (!update.name.trim()) throw new Error('Enter a name for each credit card.');
    if (!Number.isInteger(update.dueDay) || update.dueDay < 1 || update.dueDay > 31) {
      throw new Error('Enter a due day from 1 to 31.');
    }
    if (!one<{ id: string }>('SELECT id FROM cards WHERE id = ?', [update.id])) {
      throw new Error('A credit card no longer exists.');
    }
  }
  if (new Set(updates.map((update) => update.id)).size !== updates.length) {
    throw new Error('A credit card was included more than once.');
  }
  if (updates.length === 0) return;
  inTx(() => {
    updates.forEach(({ id, name, dueDay }) => {
      db.runSync('UPDATE cards SET name = ?, due_day = ? WHERE id = ?', [name.trim(), dueDay, id]);
    });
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

export function createDebtPerson(name: string) {
  const personName = name.trim();
  if (!personName) throw new Error('Enter a name for this person.');
  if (one<{ id: string }>('SELECT id FROM jars WHERE is_debt = 1 AND name = ? COLLATE NOCASE', [personName])) {
    throw new Error('A person with this name already exists.');
  }
  inTx(() => {
    db.runSync(
      'INSERT INTO jars (id, name, type, is_budget, is_debt) VALUES (?, ?, ?, 0, 1)',
      [newId(), personName, 'rollover'],
    );
  });
}

export function renameDebtPerson(jarId: string, name: string) {
  const personName = name.trim();
  if (!personName) throw new Error('Enter a name for this person.');
  if (!one<{ id: string }>('SELECT id FROM jars WHERE id = ? AND is_debt = 1', [jarId])) {
    throw new Error('This person no longer exists.');
  }
  if (one<{ id: string }>(
    'SELECT id FROM jars WHERE is_debt = 1 AND name = ? COLLATE NOCASE AND id <> ?',
    [personName, jarId],
  )) {
    throw new Error('A person with this name already exists.');
  }
  inTx(() => {
    db.runSync('UPDATE jars SET name = ? WHERE id = ?', [personName, jarId]);
  });
}

export function setBudgetJar(budgetJarId: string, month: string) {
  if (!jars(month).some((jar) => jar.id === budgetJarId && jar.id !== UNALLOC && jar.is_debt !== 1)) {
    throw new Error('Choose an active JAR as the Budget JAR.');
  }
  inTx(() => {
    db.runSync('UPDATE jars SET is_budget = CASE WHEN id = ? THEN 1 ELSE 0 END WHERE id <> ?', [budgetJarId, UNALLOC]);
  });
}

export function saveJarDetails(
  jarId: string,
  month: string,
  details: { name: string; type: 'rollover' | 'fixed'; target: number | null },
) {
  if (!details.name.trim()) throw new Error('Enter a name for the JAR.');
  if (!jars(month).some((jar) => jar.id === jarId && jar.id !== UNALLOC && jar.is_debt !== 1)) {
    throw new Error('This JAR is not active for the selected month.');
  }
  if (details.target !== null && (!Number.isSafeInteger(details.target) || details.target < 0)) {
    throw new Error('Enter a valid monthly target.');
  }
  inTx(() => {
    db.runSync('UPDATE jars SET name = ?, type = ? WHERE id = ?', [details.name.trim(), details.type, jarId]);
    db.runSync(
      'INSERT OR REPLACE INTO jar_targets (jar_id, effective_month, amount, cleared) VALUES (?,?,?,?)',
      [jarId, month, details.target ?? 0, details.target === null ? 1 : 0],
    );
  });
}

export function archiveJar(jarId: string, month: string) {
  const jar = one<{ id: string; is_budget: number; is_debt: number }>(
    'SELECT id, is_budget, is_debt FROM jars WHERE id = ?',
    [jarId],
  );
  if (!jar || jarId === UNALLOC) throw new Error('This JAR no longer exists.');
  const activeJars = jars(month).filter((item) => item.id !== UNALLOC);
  if (!activeJars.some((item) => item.id === jarId)) throw new Error('This JAR is already archived for this month.');

  // A JAR can only be archived with a zero balance. The balance covers all transactions, not just this month.
  const balance = sumOf(`SELECT
    COALESCE((SELECT SUM(amount) FROM postings WHERE jar_id = ?), 0)
      + COALESCE((SELECT SUM(amount) FROM debt_postings WHERE jar_id = ?), 0) AS s`, [jarId, jarId]);
  if (balance !== 0) {
    throw new Error(jar.is_debt === 1
      ? 'Settle this person’s balance before archiving.'
      : 'Move this JAR’s balance to zero before archiving.');
  }
  // Unpaid card charges will still land in this JAR when the card is paid, so they block archiving too.
  const unpaidCharges = one<{ count: number }>(
    `SELECT COUNT(*) AS count FROM transactions
     WHERE (jar_id = ? OR debt_jar_id = ?) AND kind = 'expense'
       AND card_id IS NOT NULL AND paid_tx_id IS NULL AND deleted = 0`,
    [jarId, jarId],
  )?.count ?? 0;
  if (unpaidCharges > 0) {
    throw new Error(jar.is_debt === 1
      ? 'Resolve this person’s unpaid card charges before archiving.'
      : 'Pay the unpaid card charges in this JAR before archiving.');
  }
  if (jar.is_debt === 1) {
    const unpaidDebtTransactions = one<{ count: number }>(
      `SELECT COUNT(*) AS count FROM transactions
       WHERE debt_jar_id = ? AND kind = 'expense'
         AND debt_paid_tx_id IS NULL AND deleted = 0
         AND (paid_by_person = 1 OR (card_id IS NOT NULL AND paid_tx_id IS NOT NULL))`,
      [jarId],
    )?.count ?? 0;
    if (unpaidDebtTransactions > 0) throw new Error('Resolve this person’s unpaid debt transactions before archiving.');
  }

  const currentBudgetJar = activeJars.find((item) => item.is_budget === 1);
  if (jar.is_budget === 1 || (!currentBudgetJar && jar.is_debt !== 1)) {
    throw new Error('Choose another active JAR as the Budget JAR before archiving this one.');
  }

  inTx(() => {
    db.runSync('INSERT OR REPLACE INTO jar_archive (jar_id, effective_month, archived) VALUES (?,?,1)', [jarId, month]);
    if (currentBudgetJar) {
      db.runSync('UPDATE jars SET is_budget = CASE WHEN id = ? THEN 1 ELSE 0 END WHERE id <> ?', [currentBudgetJar.id, UNALLOC]);
    }
  });
}

export function restoreJar(jarId: string, month: string) {
  if (!one<{ id: string }>('SELECT id FROM jars WHERE id = ? AND id <> ?', [jarId, UNALLOC])) {
    throw new Error('This JAR no longer exists.');
  }
  const archived = one<{ archived: number }>(
    'SELECT archived FROM jar_archive WHERE jar_id = ? AND effective_month <= ? ORDER BY effective_month DESC LIMIT 1',
    [jarId, month],
  )?.archived ?? 0;
  if (archived !== 1) throw new Error('This JAR is already active for this month.');
  inTx(() => {
    db.runSync('INSERT OR REPLACE INTO jar_archive (jar_id, effective_month, archived) VALUES (?,?,0)', [jarId, month]);
  });
}

// Sets a category's budget from `month` onward. amount null removes the budget from that month on.
export function saveCategoryBudget(name: string, amount: number | null, month: string, categoryId?: string) {
  if (!name.trim()) throw new Error('Enter a category name.');
  inTx(() => {
    let id: string;
    if (categoryId) {
      const existing = one<{ id: string }>('SELECT id FROM categories WHERE id = ?', [categoryId]);
      if (!existing) throw new Error('This category no longer exists.');
      const duplicate = one<{ id: string }>(
        'SELECT id FROM categories WHERE name = ? COLLATE NOCASE AND id <> ?',
        [name.trim(), categoryId],
      );
      if (duplicate) throw new Error('A category with this name already exists.');
      id = categoryId;
      db.runSync('UPDATE categories SET name = ? WHERE id = ?', [name.trim(), categoryId]);
    } else {
      const existing = one<{ id: string }>('SELECT id FROM categories WHERE name = ? COLLATE NOCASE', [name.trim()]);
      id = existing?.id ?? newId();
      if (!existing) {
        const sortOrder = one<{ next: number }>(
          'SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM categories',
        )?.next ?? 0;
        db.runSync(
          'INSERT INTO categories (id, name, sort_order) VALUES (?, ?, ?)',
          [id, name.trim(), sortOrder],
        );
      }
    }
    db.runSync('INSERT OR REPLACE INTO category_budgets (category_id, effective_month, amount) VALUES (?,?,?)', [id, month, amount]);
  });
}

export function updateCategoryDetails(
  updates: { id: string; name: string; budget: number | null }[],
  month: string,
) {
  const existingCategories = db.getAllSync<{ id: string; name: string }>('SELECT id, name FROM categories');
  const updateIds = new Set(updates.map((update) => update.id));
  const names = new Set<string>();

  if (updateIds.size !== updates.length) throw new Error('A category was included more than once.');
  for (const update of updates) {
    const name = update.name.trim();
    if (!name) throw new Error('Enter a name for each category.');
    if (!existingCategories.some((category) => category.id === update.id)) {
      throw new Error('A category no longer exists.');
    }
    if (!Number.isSafeInteger(update.budget) && update.budget !== null) {
      throw new Error('Enter a valid budget amount.');
    }
    if (update.budget !== null && update.budget < 0) throw new Error('Budget amounts cannot be negative.');

    const normalizedName = name.toLowerCase();
    if (names.has(normalizedName)) throw new Error('Category names must be unique.');
    names.add(normalizedName);
    if (existingCategories.some((category) => (
      !updateIds.has(category.id) && category.name.toLowerCase() === normalizedName
    ))) {
      throw new Error('A category with this name already exists.');
    }
  }

  if (updates.length === 0) return;
  inTx(() => {
    updates.forEach(({ id, name, budget }) => {
      db.runSync('UPDATE categories SET name = ? WHERE id = ?', [name.trim(), id]);
      db.runSync(
        'INSERT OR REPLACE INTO category_budgets (category_id, effective_month, amount) VALUES (?, ?, ?)',
        [id, month, budget],
      );
    });
  });
}

export function createCard(name: string, dueDay: number, color: AccountColor = NEW_ITEM_COLOR) {
  if (!name.trim()) throw new Error('Enter a name for the card.');
  if (!isAccountColor(color)) throw new Error('Choose a color from the list.');
  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31) throw new Error('Enter a due day from 1 to 31.');
  inTx(() => {
    const sortOrder = one<{ next: number }>('SELECT COALESCE(MAX(sort_order), -1) + 1 AS next FROM cards')?.next ?? 0;
    db.runSync('INSERT INTO cards (id, name, due_day, sort_order, color) VALUES (?,?,?,?,?)',
      [newId(), name.trim(), dueDay, sortOrder, color]);
  });
}

// Only a live (not deleted) row of the given kind can be edited. Stops stale edit screens from re-posting money.
function assertLive(id: string, kind: string) {
  const row = one<{ kind: string; deleted: number }>('SELECT kind, deleted FROM transactions WHERE id = ?', [id]);
  if (!row || row.deleted === 1 || row.kind !== kind) throw new Error('This transaction no longer exists.');
}

// A regular JAR must be active (not archived) in the month of the transaction. Unallocated Funds is always active.
function assertActiveJar(jarId: string, month: string) {
  if (!jars(month).some((jar) => jar.id === jarId && jar.is_debt !== 1)) {
    throw new Error('This JAR is archived for this month. Choose an active JAR.');
  }
}

function checkIncome(i: IncomeInput, allowedDebtJarIds: string[] = []) {
  if (i.amount <= 0) throw new Error('Enter an amount above zero.');
  if (i.allocations.some((a) => a.amount < 0)) throw new Error('Allocation amounts cannot be negative.');
  if (i.allocations.reduce((s, a) => s + a.amount, 0) > i.amount) throw new Error('The JAR allocations add up to more than the income.');
  if (i.allocations.some((allocation) => (
    !allowedDebtJarIds.includes(allocation.jarId)
    && one<{ is_debt: number }>('SELECT is_debt FROM jars WHERE id = ?', [allocation.jarId])?.is_debt === 1
  ))) {
    throw new Error('Use a Debt payment transaction for money received from or paid to a person.');
  }
  const month = i.date.slice(0, 7);
  for (const a of i.allocations) {
    if (a.amount > 0 && !allowedDebtJarIds.includes(a.jarId)) assertActiveJar(a.jarId, month);
  }
}

function writeIncome(id: string, i: IncomeInput) {
  const allocated = i.allocations.reduce((s, a) => s + a.amount, 0);
  i.allocations.forEach((a) => post(id, i.accountId, a.jarId, a.amount));
  post(id, i.accountId, UNALLOC, i.amount - allocated);
}

export function addIncome(i: IncomeInput) {
  checkIncome(i);
  inTx(() => {
    const t = insertTx({ kind: 'income', date: i.date, description: i.description, amount: i.amount, accountId: i.accountId });
    writeIncome(t, i);
  });
}

export function updateIncome(id: string, i: IncomeInput) {
  assertLive(id, 'income');
  assertDebtTransactionEditable(id);
  const existingDebtJarIds = db.getAllSync<{ jar_id: string }>(
    `SELECT DISTINCT j.id AS jar_id FROM postings p JOIN jars j ON j.id = p.jar_id
     WHERE p.tx_id = ? AND j.is_debt = 1`,
    [id],
  ).map((row) => row.jar_id);
  checkIncome(i, existingDebtJarIds);
  inTx(() => {
    db.runSync('DELETE FROM postings WHERE tx_id = ?', [id]);
    db.runSync('UPDATE transactions SET date = ?, description = ?, amount = ?, account_id = ? WHERE id = ?',
      [i.date, i.description, i.amount, i.accountId, id]);
    writeIncome(id, i);
  });
}

function checkExpense(e: ExpenseInput) {
  if (e.amount <= 0) throw new Error('Enter an amount above zero.');
  if (e.paidByPerson) {
    if (!e.debtJarId) throw new Error('Choose the person who paid for this expense.');
    if (e.accountId || e.cardId) throw new Error('An expense paid by a person cannot use your account or credit card.');
  } else if (!!e.accountId === !!e.cardId) {
    throw new Error('Choose either an account or a credit card.');
  }
  if (one<{ is_debt: number }>('SELECT is_debt FROM jars WHERE id = ?', [e.jarId])?.is_debt === 1) {
    throw new Error('Choose a regular expense JAR, separate from the Debt JAR.');
  }
  assertActiveJar(e.jarId, e.date.slice(0, 7));
  if (e.debtJarId) {
    const activePerson = jars(e.date.slice(0, 7)).some((jar) => jar.id === e.debtJarId && jar.is_debt === 1);
    if (!activePerson) throw new Error('Choose an active Debt JAR for this expense.');
  }
  if (e.categoryId && !one<{ is_budget: number }>('SELECT is_budget FROM jars WHERE id = ?', [e.jarId])?.is_budget) {
    throw new Error('Categories can only be used with the Budget JAR.');
  }
}

// Account expenses move money now. Card expenses stay out of balances until the card is paid.
function writeExpense(id: string, e: ExpenseInput) {
  if (e.accountId) {
    post(id, e.accountId, e.jarId, -e.amount);
    if (e.debtJarId) postDebt(id, e.debtJarId, -e.amount);
  } else if (e.paidByPerson && e.debtJarId) {
    postDebt(id, e.debtJarId, e.amount);
  }
}

export function addExpense(e: ExpenseInput) {
  checkExpense(e);
  inTx(() => {
    const t = insertTx({
      kind: 'expense', date: e.date, description: e.description, amount: e.amount,
      accountId: e.accountId, cardId: e.cardId, jarId: e.jarId, categoryId: e.categoryId,
      debtJarId: e.debtJarId, paidByPerson: e.paidByPerson,
    });
    writeExpense(t, e);
  });
}

export function updateExpense(id: string, e: ExpenseInput) {
  assertLive(id, 'expense');
  checkExpense(e);
  assertDebtTransactionEditable(id);
  inTx(() => {
    assertUnpaid(id);
    db.runSync('DELETE FROM postings WHERE tx_id = ?', [id]);
    db.runSync('DELETE FROM debt_postings WHERE tx_id = ?', [id]);
    db.runSync(`UPDATE transactions SET date = ?, description = ?, amount = ?, account_id = ?,
      card_id = ?, jar_id = ?, category_id = ?, debt_jar_id = ?, paid_by_person = ? WHERE id = ?`,
    [e.date, e.description, e.amount, e.accountId, e.cardId, e.jarId, e.categoryId,
      e.debtJarId ?? null, e.paidByPerson ? 1 : 0, id]);
    writeExpense(id, e);
  });
}

// Settles the chosen unpaid charges of a card from one account. Each charge's JAR is deducted.
export function payCard(p: { date: string; accountId: string; cardId: string; chargeIds: string[] }) {
  const charges = unpaidCharges(p.cardId).filter((c) => p.chargeIds.includes(c.id));
  if (charges.length === 0) throw new Error('Select at least one unpaid charge.');
  const total = charges.reduce((s, c) => s + c.amount, 0);
  inTx(() => {
    const t = insertTx({ kind: 'card_payment', date: p.date, description: 'Card payment', amount: total, accountId: p.accountId, cardId: p.cardId });
    for (const c of charges) {
      post(t, p.accountId, c.jar_id, -c.amount);
      if (c.debt_jar_id) postDebt(t, c.debt_jar_id, -c.amount);
      db.runSync('UPDATE transactions SET paid_tx_id = ? WHERE id = ?', [t, c.id]);
    }
  });
}

export function settleDebtTransactions(p: {
  date: string; accountId: string | null; debtJarId: string; transactionIds: string[];
}) {
  const ids = [...new Set(p.transactionIds)];
  if (ids.length === 0 || ids.length !== p.transactionIds.length) {
    throw new Error('Select one or more unpaid debt transactions.');
  }
  if (!jars(p.date.slice(0, 7)).some((jar) => jar.id === p.debtJarId && jar.is_debt === 1)) {
    throw new Error('Choose an active Debt JAR.');
  }
  // Balances may go negative (PRD section 3), so settling is not capped at the person's balance.
  const person = one<{ name: string }>('SELECT name FROM jars WHERE id = ? AND is_debt = 1', [p.debtJarId]);
  if (!person) throw new Error('This person no longer exists.');

  const candidates = unpaidDebtTransactions(p.debtJarId);
  const selected = candidates.filter((transaction) => ids.includes(transaction.id));
  if (selected.length !== ids.length) {
    throw new Error('Some selected debt transactions have already been paid or are not ready to settle.');
  }
  const netAmount = selected.reduce(
    (sum, transaction) => sum + transaction.amount * (transaction.direction === 'sent' ? 1 : -1),
    0,
  );
  const amount = Math.abs(netAmount);
  const paymentAccountId = netAmount === 0 ? null : p.accountId;
  if (netAmount !== 0) {
    if (!paymentAccountId || !one<{ id: string }>('SELECT id FROM accounts WHERE id = ?', [paymentAccountId])) {
      throw new Error('Choose an active account for the payment.');
    }
  }

  inTx(() => {
    const paymentId = insertTx({
      kind: netAmount > 0 ? 'debt_payment_out' : netAmount < 0 ? 'debt_payment_in' : 'debt_offset',
      date: p.date,
      description: netAmount !== 0
        ? `Debt settlement with ${person.name}`
        : `Offset debts with ${person.name}`,
      amount,
      accountId: paymentAccountId,
      debtJarId: netAmount === 0 ? p.debtJarId : null,
    });
    if (paymentAccountId) {
      const balanceChange = netAmount > 0 ? -amount : amount;
      post(paymentId, paymentAccountId, UNALLOC, balanceChange);
      postDebt(paymentId, p.debtJarId, balanceChange);
    }
    selected.forEach((transaction) => {
      db.runSync('UPDATE transactions SET debt_paid_tx_id = ? WHERE id = ?', [paymentId, transaction.id]);
    });
  });
}

export function addTransfer(x: { date: string; description: string; fromId: string; toId: string; jarId: string; amount: number }) {
  if (x.amount <= 0) throw new Error('Enter an amount above zero.');
  if (x.fromId === x.toId) throw new Error('Choose two different accounts.');
  if (one<{ is_debt: number }>('SELECT is_debt FROM jars WHERE id = ?', [x.jarId])?.is_debt === 1) {
    throw new Error('Use income or expense transactions to change a Debt JAR balance.');
  }
  assertActiveJar(x.jarId, x.date.slice(0, 7));
  inTx(() => {
    const t = insertTx({ kind: 'transfer', date: x.date, description: x.description, amount: x.amount, accountId: x.fromId, toAccountId: x.toId, jarId: x.jarId });
    post(t, x.fromId, x.jarId, -x.amount);
    post(t, x.toId, x.jarId, x.amount);
  });
}

export function addAllocation(x: { date: string; accountId: string; fromJar: string; toJar: string; amount: number }) {
  if (x.amount <= 0) throw new Error('Enter an amount above zero.');
  if (x.fromJar === x.toJar) throw new Error('Choose two different JARs.');
  if (one<{ is_debt: number }>('SELECT is_debt FROM jars WHERE id IN (?, ?) AND is_debt = 1', [x.fromJar, x.toJar])) {
    throw new Error('Use income or expense transactions to change a Debt JAR balance.');
  }
  assertActiveJar(x.fromJar, x.date.slice(0, 7));
  assertActiveJar(x.toJar, x.date.slice(0, 7));
  inTx(() => {
    const t = insertTx({ kind: 'allocation', date: x.date, amount: x.amount, accountId: x.accountId, jarId: x.fromJar, toJarId: x.toJar });
    post(t, x.accountId, x.fromJar, -x.amount);
    post(t, x.accountId, x.toJar, x.amount);
  });
}

// Deleting a card payment restores its charges to unpaid. Paid charges can't be deleted directly.
export function deleteTransaction(id: string) {
  assertDebtTransactionEditable(id);
  assertUnpaid(id);
  inTx(() => {
    db.runSync('DELETE FROM postings WHERE tx_id = ?', [id]);
    db.runSync('DELETE FROM debt_postings WHERE tx_id = ?', [id]);
    db.runSync('UPDATE transactions SET paid_tx_id = NULL WHERE paid_tx_id = ?', [id]);
    db.runSync('UPDATE transactions SET debt_paid_tx_id = NULL WHERE debt_paid_tx_id = ?', [id]);
    db.runSync('UPDATE transactions SET deleted = 1 WHERE id = ?', [id]);
  });
}

// ---------- undo support ----------

export type TxSnapshot = {
  id: string;
  postings: { account_id: string; jar_id: string; amount: number }[];
  debtPostings: { jar_id: string; amount: number }[];
  paidTxId: string | null;
  debtPaidTxId: string | null;
  linkedCharges: string[];
  linkedDebtTransactions: string[];
};

// Captures what deleteTransaction removes, so restoreTransaction can put it back.
export function snapshotTransaction(id: string): TxSnapshot {
  const row = one<{ paid_tx_id: string | null; debt_paid_tx_id: string | null }>(
    'SELECT paid_tx_id, debt_paid_tx_id FROM transactions WHERE id = ? AND deleted = 0',
    [id],
  );
  if (!row) throw new Error('This transaction no longer exists.');
  return {
    id,
    postings: db.getAllSync<{ account_id: string; jar_id: string; amount: number }>(
      'SELECT account_id, jar_id, amount FROM postings WHERE tx_id = ?', [id],
    ),
    debtPostings: db.getAllSync<{ jar_id: string; amount: number }>(
      'SELECT jar_id, amount FROM debt_postings WHERE tx_id = ?', [id],
    ),
    paidTxId: row.paid_tx_id,
    debtPaidTxId: row.debt_paid_tx_id,
    linkedCharges: db.getAllSync<{ id: string }>('SELECT id FROM transactions WHERE paid_tx_id = ?', [id]).map((r) => r.id),
    linkedDebtTransactions: db.getAllSync<{ id: string }>(
      'SELECT id FROM transactions WHERE debt_paid_tx_id = ?', [id],
    ).map((r) => r.id),
  };
}

export function restoreTransaction(s: TxSnapshot) {
  const row = one<{ deleted: number }>('SELECT deleted FROM transactions WHERE id = ?', [s.id]);
  if (!row || row.deleted === 0) throw new Error('This item can’t be restored because it has changed since it was deleted.');
  for (const chargeId of s.linkedCharges) {
    const charge = one<{ deleted: number; paid_tx_id: string | null }>(
      'SELECT deleted, paid_tx_id FROM transactions WHERE id = ?', [chargeId],
    );
    if (!charge || charge.deleted === 1 || charge.paid_tx_id !== null) {
      throw new Error('Can’t undo this delete: its card charges have been paid again or changed. Nothing was changed.');
    }
  }
  for (const debtId of s.linkedDebtTransactions) {
    const item = one<{ deleted: number; debt_paid_tx_id: string | null }>(
      'SELECT deleted, debt_paid_tx_id FROM transactions WHERE id = ?', [debtId],
    );
    if (!item || item.deleted === 1 || item.debt_paid_tx_id !== null) {
      throw new Error('Can’t undo this delete: its debt items have been settled again or changed. Nothing was changed.');
    }
  }
  inTx(() => {
    db.runSync(
      'UPDATE transactions SET deleted = 0, paid_tx_id = ?, debt_paid_tx_id = ? WHERE id = ?',
      [s.paidTxId, s.debtPaidTxId, s.id],
    );
    s.postings.forEach((p) => {
      db.runSync('INSERT INTO postings (tx_id, account_id, jar_id, amount) VALUES (?,?,?,?)', [s.id, p.account_id, p.jar_id, p.amount]);
    });
    s.debtPostings.forEach((p) => {
      db.runSync('INSERT INTO debt_postings (tx_id, jar_id, amount) VALUES (?,?,?)', [s.id, p.jar_id, p.amount]);
    });
    s.linkedCharges.forEach((chargeId) => {
      db.runSync('UPDATE transactions SET paid_tx_id = ? WHERE id = ?', [s.id, chargeId]);
    });
    s.linkedDebtTransactions.forEach((debtId) => {
      db.runSync('UPDATE transactions SET debt_paid_tx_id = ? WHERE id = ?', [s.id, debtId]);
    });
  });
}
