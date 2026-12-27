// Storage and context for quick entry.
//   - User dictionary: quick_entry_rules table
//   - Learned categories and last-used source: app_settings (JSON)
//   - Budget JAR: read from the JAR settings for the entry's month
import { accounts, cards, categories, db, getSetting, jars, setSetting, UNALLOC } from './db';
import { notify } from './store';
import {
  learnCategory,
  normalizeKey,
  parseQuickEntry,
  PaymentSource,
  QuickEntryContext,
  QuickEntryDraft,
  QuickRule,
  validateRuleKeyword,
} from './quick-entry';

export type DictionaryRow = { keyword: string; categoryId: string; categoryName: string | null };

const LEARNED_KEY = 'quick_entry.learned_categories';
const LAST_SOURCE_KEY = 'quick_entry.last_source';

/** The Budget JAR active for `month` (YYYY-MM). Null when none is set. */
export function loadBudgetJar(month: string): { id: string; name: string } | null {
  const active = jars(month).find((jar) => jar.is_budget === 1 && jar.id !== UNALLOC && jar.is_debt !== 1);
  return active ? { id: active.id, name: active.name } : null;
}

// ---------- user dictionary ----------

export function loadDictionary(): DictionaryRow[] {
  return db.getAllSync<DictionaryRow>(`SELECT r.keyword, r.category_id AS categoryId, c.name AS categoryName
    FROM quick_entry_rules r LEFT JOIN categories c ON c.id = r.category_id
    ORDER BY r.keyword COLLATE NOCASE`);
}

/** Rules in the parser's shape. Rules whose category was removed are left out. */
export function loadDictionaryRules(): QuickRule[] {
  return loadDictionary()
    .filter((row) => row.categoryName !== null)
    .map((row) => ({ keyword: row.keyword, categoryId: row.categoryId }));
}

/** Adds a word or phrase, or changes its category if it already exists. */
export function setDictionaryEntry(keyword: string, categoryId: string) {
  const clean = validateRuleKeyword(keyword);
  const category = db.getFirstSync<{ id: string }>('SELECT id FROM categories WHERE id = ?', [categoryId]);
  if (!category) throw new Error('Choose an existing category.');
  db.runSync(
    'INSERT OR REPLACE INTO quick_entry_rules (keyword, category_id) VALUES (?, ?)',
    [clean, categoryId],
  );
  notify();
}

export function deleteDictionaryEntry(keyword: string) {
  db.runSync('DELETE FROM quick_entry_rules WHERE keyword = ?', [normalizeKey(keyword)]);
  notify();
}

// ---------- learned categories ----------

export function loadLearnedCategories(): Record<string, string> {
  const raw = getSetting(LEARNED_KEY);
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, string>)
      : {};
  } catch {
    return {};
  }
}

/**
 * Call only when the user picked a category in the form and no dictionary rule applied.
 * Learned entries never override the dictionary, so this is only a fallback.
 */
export function rememberCategory(description: string, categoryId: string) {
  const next = learnCategory(loadLearnedCategories(), description, categoryId);
  setSetting(LEARNED_KEY, JSON.stringify(next));
}

// ---------- last-used source ----------

export function loadLastUsed(): PaymentSource | null {
  const raw = getSetting(LAST_SOURCE_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw);
    if ((parsed?.kind === 'account' || parsed?.kind === 'card') && typeof parsed.id === 'string') {
      return parsed as PaymentSource;
    }
    return null;
  } catch {
    return null;
  }
}

export function saveLastUsed(source: PaymentSource) {
  setSetting(LAST_SOURCE_KEY, JSON.stringify(source));
}

// ---------- parsing ----------

export function buildQuickEntryContext(today: string, budgetMonth: string): QuickEntryContext {
  return {
    today,
    categories: categories(today.slice(0, 7)).map((c) => ({ id: c.id, name: c.name })),
    dictionary: loadDictionaryRules(),
    learned: loadLearnedCategories(),
    accounts: accounts().map((a) => ({ id: a.id, name: a.name })),
    cards: cards().map((c) => ({ id: c.id, name: c.name })),
    lastUsed: loadLastUsed(),
    budgetJar: loadBudgetJar(budgetMonth),
  };
}

/**
 * Parses an entry. The Budget JAR comes from the entry's own month, because the date
 * can be a previous month (e.g. "500 landers yesterday" on the 1st).
 */
export function quickEntryDraft(text: string, today: string): QuickEntryDraft | null {
  const currentMonth = today.slice(0, 7);
  const first = parseQuickEntry(text, buildQuickEntryContext(today, currentMonth));
  if (!first || first.date.slice(0, 7) === currentMonth) return first;
  return parseQuickEntry(text, buildQuickEntryContext(today, first.date.slice(0, 7)));
}
