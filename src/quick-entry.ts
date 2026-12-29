// Quick entry: turns a short phrase such as "500 landers gcash" into an expense draft.
// Pure functions only (no database access), so it works offline and is easy to test.
//
// Every entry goes to the Budget JAR by default. Categories only exist on the Budget JAR,
// so when no Budget JAR is set, the entry gets no JAR and no category.
//
// Category precedence (highest first):
//   1. A category typed in this phrase, e.g. "500 landers electricity"
//   2. The user's dictionary, e.g. "landers" -> Grocery
//   3. Learned categories from past choices. These only fill gaps and never override the dictionary.
import { isoOf, parseDate, parseMoney } from './money';

export type QuickCategory = { id: string; name: string };
export type QuickNamed = { id: string; name: string };

/** A user-defined rule: when the note contains `keyword`, use `categoryId`. */
export type QuickRule = { keyword: string; categoryId: string };

/** Where the money comes from: a bank/e-wallet account, or a credit card. */
export type PaymentSource = { kind: 'account'; id: string } | { kind: 'card'; id: string };

export type CategorySource = 'typed' | 'dictionary' | 'learned';

export type QuickEntryContext = {
  /** Today as ISO YYYY-MM-DD. Used when the phrase has no date. */
  today: string;
  /** Categories the user can pick from. Rules and learned ids pointing elsewhere are ignored. */
  categories: QuickCategory[];
  /** The user's own dictionary. */
  dictionary: QuickRule[];
  /** Learned mappings: normalized description -> category id. */
  learned: Record<string, string>;
  /** Accounts in display order. */
  accounts: QuickNamed[];
  /** Credit cards. */
  cards: QuickNamed[];
  /** The source used for the most recent expense, if any. */
  lastUsed: PaymentSource | null;
  /** The active Budget JAR for the entry's month. Null when none is set. */
  budgetJar: QuickNamed | null;
};

export type QuickEntryDraft = {
  /** Amount in integer centavos. */
  amount: number;
  /** Capitalized note, e.g. "Landers". */
  description: string;
  /** ISO YYYY-MM-DD. */
  date: string;
  categoryId: string | null;
  /** Where the category came from. Null when the form must ask. */
  categorySource: CategorySource | null;
  /** The dictionary keyword that matched, when categorySource is 'dictionary'. */
  matchedKeyword: string | null;
  /**
   * A date-looking word that is not a real date (e.g. "13-40-2026", "12-31-26"). It is left out of the note,
   * and the save is refused with a message. Null when every date-looking word was valid.
   */
  invalidDate: string | null;
  /**
   * A word in the phrase matches more than one account or card (e.g. "cc" with two cards).
   * The parser doesn't guess in this case; the form should ask which one.
   */
  ambiguousWord: string | null;
  /** The JAR to charge: the Budget JAR. Null when none is set; the form must ask. */
  jarId: string | null;
  /** True when no Budget JAR is set, so the form must pick a JAR. */
  needsJar: boolean;
  /** True when no category could be picked; the form should ask once. */
  needsCategory: boolean;
  /**
   * Account or card to charge. Null only when the user has no accounts or cards yet.
   * `paymentSourceFromPhrase` is true when the user named it.
   */
  paymentSource: PaymentSource | null;
  paymentSourceFromPhrase: boolean;
};

// "500", "500.5", "500.50", "₱500", "1,250", "₱1,250.00"
const MONEY_TOKEN = /^₱?\d{1,3}(,\d{3})+(\.\d{1,2})?$|^₱?\d+(\.\d{1,2})?$/;

// Words that mean "a credit card" rather than a note word.
const CARD_HINTS = new Set(['cc', 'card', 'credit']);
const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;
// Anything that looks like a date, valid or not. Checked after the real date formats.
const DATE_LIKE = /^\d{1,4}-\d{1,2}-\d{1,4}$/;

// Words that carry no meaning in a note.
const FILLER_WORDS = new Set(['spent', 'paid', 'at', 'on', 'for', 'to', 'the', 'a', 'an', 'php', '₱']);

export const normalizeKey = (text: string) => text.trim().replace(/\s+/g, ' ').toLowerCase();

/** Checks a dictionary keyword and returns its normalized form. Throws a user-facing message. */
export function validateRuleKeyword(keyword: string): string {
  const clean = normalizeKey(keyword);
  if (!clean) throw new Error('Enter a word or phrase to match.');
  if (!/[a-z]/.test(clean)) throw new Error('The keyword needs at least one letter.');
  if (clean.length > 40) throw new Error('Keep the keyword under 40 characters.');
  return clean;
}

const capitalize = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

const addDays = (iso: string, days: number) => {
  const d = new Date(`${iso}T00:00:00`);
  d.setDate(d.getDate() + days);
  return isoOf(d);
};

const findCategory = (categories: QuickCategory[], word: string) =>
  categories.find((c) => c.name.toLowerCase() === word.toLowerCase());

const phraseLength = (phrase: string) => normalizeKey(phrase).split(' ').length;

/** Position of a (possibly multi-word) phrase inside the words, or -1. Case-insensitive. */
const findPhrase = (words: string[], phrase: string): number => {
  const parts = normalizeKey(phrase).split(' ');
  for (let i = 0; i + parts.length <= words.length; i++) {
    if (parts.every((p, j) => words[i + j].toLowerCase() === p)) return i;
  }
  return -1;
};

const sourceExists = (ctx: QuickEntryContext, source: PaymentSource | null) => {
  if (!source) return false;
  const list = source.kind === 'account' ? ctx.accounts : ctx.cards;
  return list.some((item) => item.id === source.id);
};

// Finds an account or card name inside the words. Longer names are tried first, so "BPI Savings" beats "BPI".
const matchPaymentName = (
  words: string[],
  ctx: QuickEntryContext,
): { source: PaymentSource; rest: string[] } | null => {
  const candidates: { source: PaymentSource; name: string }[] = [
    ...ctx.accounts.map((a) => ({ source: { kind: 'account' as const, id: a.id }, name: a.name })),
    ...ctx.cards.map((c) => ({ source: { kind: 'card' as const, id: c.id }, name: c.name })),
  ].sort((x, y) => phraseLength(y.name) - phraseLength(x.name));

  for (const { source, name } of candidates) {
    const index = findPhrase(words, name);
    if (index !== -1) {
      const length = phraseLength(name);
      return { source, rest: [...words.slice(0, index), ...words.slice(index + length)] };
    }
  }
  return null;
};

type SourceCandidate = { source: PaymentSource; nameWords: string[] };

const sourceCandidates = (ctx: QuickEntryContext): SourceCandidate[] => [
  ...ctx.accounts.map((a) => ({ source: { kind: 'account' as const, id: a.id }, nameWords: a.name.toLowerCase().split(/\s+/) })),
  ...ctx.cards.map((c) => ({ source: { kind: 'card' as const, id: c.id }, nameWords: c.name.toLowerCase().split(/\s+/) })),
];

/** The first word that matches more than one account or card, or null. */
const findAmbiguousWord = (words: string[], ctx: QuickEntryContext): string | null => {
  const candidates = sourceCandidates(ctx);
  const hit = words.find((w) => candidates.filter((c) => c.nameWords.includes(w.toLowerCase())).length > 1);
  return hit ?? null;
};

// A single word of a name, e.g. "bdo" for "BDO Main". Used only when exactly one account or card has that word,
// so an ambiguous word like "cc" (two cards) stays in the note instead of guessing.
const matchPaymentWord = (
  words: string[],
  ctx: QuickEntryContext,
): { source: PaymentSource; rest: string[] } | null => {
  const candidates = sourceCandidates(ctx);
  for (let i = 0; i < words.length; i++) {
    const word = words[i].toLowerCase();
    const hits = candidates.filter((c) => c.nameWords.includes(word));
    if (hits.length === 1) {
      return { source: hits[0].source, rest: words.filter((_, j) => j !== i) };
    }
  }
  return null;
};

// Dictionary rules whose category still exists. Longer keywords win ("petron city" beats "petron").
const matchRule = (words: string[], ctx: QuickEntryContext): QuickRule | null => {
  const valid = ctx.dictionary
    .filter((rule) => ctx.categories.some((c) => c.id === rule.categoryId))
    .sort((x, y) => phraseLength(y.keyword) - phraseLength(x.keyword));
  return valid.find((rule) => findPhrase(words, rule.keyword) !== -1) ?? null;
};

/**
 * Parses a phrase like:
 *   "500 landers"                   -> ₱500.00, "Landers", today, dictionary: Grocery
 *   "1,250 meralco"                 -> ₱1,250.00, "Meralco", today, dictionary: Electricity
 *   "₱1,250.50 meralco electricity" -> ₱1,250.50, "Meralco", typed: Electricity
 *   "landers 500 gcash yesterday"   -> ₱500.00, "Landers", yesterday, GCash
 *   "500 landers 12-20-2026"        -> ₱500.00, "Landers", 2026-12-20
 * Returns null when no valid amount is found.
 */
export function parseQuickEntry(input: string, ctx: QuickEntryContext): QuickEntryDraft | null {
  let amount: number | null = null;
  let date = ctx.today;
  let invalidDate: string | null = null;
  const words: string[] = [];

  for (const token of input.trim().split(/\s+/).filter(Boolean)) {
    const lower = token.toLowerCase();

    if (lower === 'today') {
      date = ctx.today;
      continue;
    }
    if (lower === 'yesterday') {
      date = addDays(ctx.today, -1);
      continue;
    }
    const normalized = token.replace(/\//g, '-');
    const iso = normalized.match(ISO_DATE);
    const explicitDate = iso ? parseDate(`${iso[2]}-${iso[3]}-${iso[1]}`) : parseDate(normalized);
    if (explicitDate) {
      date = explicitDate;
      continue;
    }
    if (DATE_LIKE.test(normalized)) {
      invalidDate ??= token;
      continue;
    }

    if (amount === null && MONEY_TOKEN.test(token)) {
      const cents = parseMoney(token);
      if (cents !== null && cents > 0) {
        amount = cents;
        continue;
      }
    }

    if (FILLER_WORDS.has(lower)) continue;
    words.push(token);
  }

  if (amount === null) return null;

  // 1. An account or card named in the phrase, e.g. "500 landers gcash".
  let remaining = words;
  let paymentSource: PaymentSource | null = null;
  let paymentSourceFromPhrase = false;
  let ambiguousWord: string | null = null;
  const named = matchPaymentName(remaining, ctx) ?? matchPaymentWord(remaining, ctx);
  if (named) {
    paymentSource = named.source;
    paymentSourceFromPhrase = true;
    remaining = named.rest;
    // A second account or card in the same phrase, e.g. "500 bdo gcash". The parser does not pick one; the form asks.
    const before = remaining;
    const second = matchPaymentName(remaining, ctx) ?? matchPaymentWord(remaining, ctx);
    if (second) {
      ambiguousWord = before.filter((w) => !second.rest.includes(w)).join(' ');
      remaining = second.rest;
    }
  }

  // A card hint such as "cc" is never kept in the note. With one card it picks that card;
  // with several, or next to an account, the form asks which card.
  const hintIndex = remaining.findIndex((w) => CARD_HINTS.has(w.toLowerCase()));
  if (hintIndex !== -1 && ctx.cards.length > 0) {
    const hint = remaining[hintIndex];
    remaining = remaining.filter((_, i) => i !== hintIndex);
    if (!named) {
      paymentSource = { kind: 'card', id: ctx.cards[0].id };
      paymentSourceFromPhrase = true;
      if (ctx.cards.length > 1) ambiguousWord ??= hint;
    } else if (paymentSource?.kind === 'account') {
      ambiguousWord ??= hint;
    }
  }

  if (!named && ambiguousWord === null) ambiguousWord = findAmbiguousWord(remaining, ctx);

  let categoryId: string | null = null;
  let categorySource: CategorySource | null = null;
  let matchedKeyword: string | null = null;

  // 2. A category typed in this phrase, e.g. "500 landers grocery".
  const categoryIndex = remaining.findIndex((w) => findCategory(ctx.categories, w));
  if (categoryIndex !== -1) {
    categoryId = findCategory(ctx.categories, remaining[categoryIndex])?.id ?? null;
    categorySource = 'typed';
    remaining = remaining.filter((_, i) => i !== categoryIndex);
  }

  const description = remaining.map(capitalize).join(' ');

  // 3. The user's dictionary. Matches inside the note; the note keeps the words.
  if (categoryId === null) {
    const rule = matchRule(remaining, ctx);
    if (rule) {
      categoryId = rule.categoryId;
      categorySource = 'dictionary';
      matchedKeyword = rule.keyword;
    }
  }

  // 4. Learned categories. Only reached when nothing above applied.
  if (categoryId === null) {
    const learnedId = ctx.learned[normalizeKey(description)];
    if (learnedId && ctx.categories.some((c) => c.id === learnedId)) {
      categoryId = learnedId;
      categorySource = 'learned';
    }
  }

  // 5. Account: named in the phrase, else the last one used, else the first account, else the first card.
  if (paymentSource === null) {
    if (sourceExists(ctx, ctx.lastUsed)) {
      paymentSource = ctx.lastUsed;
    } else if (ctx.accounts.length > 0) {
      paymentSource = { kind: 'account', id: ctx.accounts[0].id };
    } else if (ctx.cards.length > 0) {
      paymentSource = { kind: 'card', id: ctx.cards[0].id };
    }
  }

  // Categories are only valid on the Budget JAR. Without one, drop any category.
  const jarId = ctx.budgetJar?.id ?? null;
  if (jarId === null) {
    categoryId = null;
    categorySource = null;
    matchedKeyword = null;
  }

  return {
    amount,
    description,
    date,
    categoryId,
    categorySource,
    matchedKeyword,
    ambiguousWord,
    invalidDate,
    jarId,
    needsJar: jarId === null,
    needsCategory: categoryId === null,
    paymentSource,
    paymentSourceFromPhrase,
  };
}

/** Returns a copy of the learned map with this description linked to a category. */
export function learnCategory(
  learned: Record<string, string>,
  description: string,
  categoryId: string,
): Record<string, string> {
  const key = normalizeKey(description);
  if (!key) return learned;
  return { ...learned, [key]: categoryId };
}
