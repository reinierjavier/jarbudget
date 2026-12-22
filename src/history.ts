import { db } from './db';

// Change history for income and expense transactions. SQLite triggers record every create, edit,
// and delete, so no screen has to log anything. Deleted items stay in the table (soft delete).
export type Snapshot = {
  date: string;
  description: string;
  amount: number;
  account_id: string | null;
  card_id: string | null;
  jar_id: string | null;
  category_id: string | null;
  debt_jar_id: string | null;
  paid_by_person: number;
};

export type HistoryRow = {
  id: number;
  tx_id: string;
  action: string;
  at: string;
  before: string | null;
  description: string | null;
  amount: number | null;
};

// Values before the change, stored as JSON so an edit or delete can be shown later.
const SNAPSHOT_OLD = `json_object('date', OLD.date, 'description', OLD.description, 'amount', OLD.amount,
  'account_id', OLD.account_id, 'card_id', OLD.card_id, 'jar_id', OLD.jar_id, 'category_id', OLD.category_id,
  'debt_jar_id', OLD.debt_jar_id, 'paid_by_person', OLD.paid_by_person)`;

export function installHistory() {
  db.execSync(`
CREATE TABLE IF NOT EXISTS tx_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  tx_id TEXT NOT NULL,
  action TEXT NOT NULL,
  at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  before TEXT
);
CREATE INDEX IF NOT EXISTS tx_history_tx ON tx_history (tx_id);
DROP TRIGGER IF EXISTS tx_history_edited;
DROP TRIGGER IF EXISTS tx_history_deleted;
CREATE TRIGGER IF NOT EXISTS tx_history_created AFTER INSERT ON transactions
WHEN NEW.kind IN ('income', 'expense')
BEGIN
  INSERT INTO tx_history (tx_id, action) VALUES (NEW.id, 'created');
END;
CREATE TRIGGER IF NOT EXISTS tx_history_edited AFTER UPDATE OF date, description, amount, account_id, card_id, jar_id, category_id, debt_jar_id, paid_by_person ON transactions
WHEN NEW.kind IN ('income', 'expense') AND NEW.deleted = 0
  AND (OLD.date IS NOT NEW.date OR OLD.description IS NOT NEW.description OR OLD.amount IS NOT NEW.amount
    OR OLD.account_id IS NOT NEW.account_id OR OLD.card_id IS NOT NEW.card_id
    OR OLD.jar_id IS NOT NEW.jar_id OR OLD.category_id IS NOT NEW.category_id
    OR OLD.debt_jar_id IS NOT NEW.debt_jar_id OR OLD.paid_by_person IS NOT NEW.paid_by_person)
BEGIN
  INSERT INTO tx_history (tx_id, action, before) VALUES (NEW.id, 'edited', ${SNAPSHOT_OLD});
END;
CREATE TRIGGER IF NOT EXISTS tx_history_deleted AFTER UPDATE OF deleted ON transactions
WHEN NEW.kind IN ('income', 'expense') AND NEW.deleted = 1 AND OLD.deleted = 0
BEGIN
  INSERT INTO tx_history (tx_id, action, before) VALUES (NEW.id, 'deleted', ${SNAPSHOT_OLD});
END;
`);
}

// Newest first. Pass a transaction id for one item's history, or null for all recent changes.
export const changeHistory = (txId: string | null) =>
  db.getAllSync<HistoryRow>(
    `SELECT h.id, h.tx_id, h.action, h.at, h.before, t.description, t.amount
     FROM tx_history h LEFT JOIN transactions t ON t.id = h.tx_id
     ${txId ? 'WHERE h.tx_id = ?' : ''}
     ORDER BY h.id DESC LIMIT 200`,
    txId ? [txId] : [],
  );

installHistory();
