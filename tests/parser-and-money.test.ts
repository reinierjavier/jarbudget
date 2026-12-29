// Tests for the pure helpers: money parsing and formatting, dates, budget status, and the quick-entry parser.
// Run with: npm test
import { parseMoney, fmt, parseDate, maskDate, budgetStatus, shiftMonth, toDisplay } from '../src/money';
import { parseQuickEntry, QuickEntryContext } from '../src/quick-entry';
import { test, eq, throws, finish } from './helpers';

console.log('money.ts: parsing');
const parseCases: [string, number | null][] = [
  ['500', 50000], ['500.5', 50050], ['500.50', 50050], ['0.05', 5], ['0', 0], ['₱1,234.56', 123456],
  ['1,000,000', 100000000], ['', null], ['   ', null], ['₱', null], ['-5', null], ['1.005', null],
  ['1.', null], ['.5', null], ['abc', null], ['1e3', null], ['12.3.4', null], [' 10 ', 1000],
  ['0.1', 10], ['007', 700], ['99999999999999', 9999999999999900],
];
for (const [input, expected] of parseCases) {
  test(`parseMoney(${JSON.stringify(input)}) = ${expected}`, () => eq(parseMoney(input), expected));
}

console.log('\nmoney.ts: formatting');
const fmtCases: [number, string][] = [
  [0, '₱0.00'], [5, '₱0.05'], [-5, '−₱0.05'], [123456, '₱1,234.56'], [-100000000, '−₱1,000,000.00'], [100, '₱1.00'],
];
for (const [cents, expected] of fmtCases) test(`fmt(${cents}) = ${expected}`, () => eq(fmt(cents), expected));
test('fmt with sign shows + for income', () => eq(fmt(500, true), '+₱5.00'));
test('fmt with sign shows nothing extra for zero', () => eq(fmt(0, true), '₱0.00'));

console.log('\nmoney.ts: dates');
const dateCases: [string, string | null][] = [
  ['12-31-2026', '2026-12-31'], ['02-29-2026', null], ['02-29-2028', '2028-02-29'], ['02-30-2026', null],
  ['13-01-2026', null], ['00-10-2026', null], ['01-00-2026', null], ['12-31-26', null], ['', null], ['2026-12-31', null],
];
for (const [input, expected] of dateCases) test(`parseDate(${JSON.stringify(input)}) = ${expected}`, () => eq(parseDate(input), expected));
const maskCases: [string, string][] = [
  ['', ''], ['1', '1'], ['12', '12'], ['123', '12-3'], ['12312026', '12-31-2026'], ['1231202699', '12-31-2026'], ['12a3', '12-3'],
];
for (const [input, expected] of maskCases) test(`maskDate(${JSON.stringify(input)}) = ${expected}`, () => eq(maskDate(input), expected));
test('shiftMonth across the year end', () => eq(shiftMonth('2026-12', 1), '2027-01'));
test('shiftMonth backwards across the year start', () => eq(shiftMonth('2027-01', -1), '2026-12'));
test('toDisplay converts ISO to MM-DD-YYYY', () => eq(toDisplay('2026-03-07'), '03-07-2026'));

console.log('\nmoney.ts: budget status');
test('no spending shows No Activity even with no budget', () => eq(budgetStatus(0, null), 'No Activity'));
test('spending with no budget shows No budget', () => eq(budgetStatus(5, null), 'No budget'));
test('exactly 90% of budget is Near Limit', () => eq(budgetStatus(900, 1000), 'Near Limit'));
test('exactly the budget is Near Limit, one centavo over is Over Budget', () => {
  eq(budgetStatus(1000, 1000), 'Near Limit'); eq(budgetStatus(1001, 1000), 'Over Budget');
});

// ---------- quick entry ----------
const ctx: QuickEntryContext = {
  today: '2026-12-29',
  categories: [{ id: 'c-groc', name: 'Grocery' }, { id: 'c-elec', name: 'Electricity' }, { id: 'c-gas', name: 'Gas' }],
  dictionary: [{ keyword: 'landers', categoryId: 'c-groc' }, { keyword: 'meralco', categoryId: 'c-elec' }],
  learned: {},
  accounts: [{ id: 'a1', name: 'BDO' }, { id: 'a2', name: 'GCash' }],
  cards: [{ id: 'k1', name: 'BPI' }, { id: 'k2', name: 'Metro' }],
  lastUsed: null,
  budgetJar: { id: 'j-budget', name: 'Monthly' },
};
const oneCard: QuickEntryContext = { ...ctx, cards: [{ id: 'k1', name: 'BPI' }] };
const parse = (text: string, c = ctx) => {
  const r = parseQuickEntry(text, c);
  if (!r) throw new Error(`no draft for ${JSON.stringify(text)}`);
  return r;
};

console.log('\nquick entry: amounts and notes');
test('"500 landers" is ₱500 for Landers on Grocery from the first account', () => {
  const r = parse('500 landers');
  eq(r.amount, 50000); eq(r.description, 'Landers'); eq(r.categoryId, 'c-groc'); eq(r.paymentSource!.id, 'a1');
});
test('"1,250.50 landers bdo" parses the amount and names the account', () => {
  const r = parse('1,250.50 landers bdo'); eq(r.amount, 125050); eq(r.paymentSource!.id, 'a1'); eq(r.paymentSourceFromPhrase, true);
});
test('"₱1,250 meralco" maps to Electricity', () => eq(parse('₱1,250 meralco').categoryId, 'c-elec'));
test('a typed category wins over the dictionary', () => eq(parse('500 landers gas').categoryId, 'c-gas'));
test('an amount alone gives a draft with an empty note', () => eq(parse('500').description, ''));
test('no amount gives no draft', () => eq(parseQuickEntry('landers', ctx), null));
test('zero and negative amounts give no draft', () => {
  eq(parseQuickEntry('0 landers', ctx), null); eq(parseQuickEntry('-500 landers', ctx), null);
});
test('malformed amounts give no draft', () => {
  eq(parseQuickEntry('500.999 landers', ctx), null); eq(parseQuickEntry('500.5.5 landers', ctx), null); eq(parseQuickEntry('1e3 landers', ctx), null);
});
test('empty input gives no draft', () => { eq(parseQuickEntry('', ctx), null); eq(parseQuickEntry('   ', ctx), null); });
test('a huge amount stays exact in centavos', () => eq(parse('99999999999 landers').amount, 9999999999900));

console.log('\nquick entry: dates');
test('"landers 500 yesterday" dates the draft yesterday', () => eq(parse('500 landers yesterday').date, '2026-12-28'));
test('a valid MM-DD-YYYY date is used and removed from the note', () => {
  const r = parse('500 landers 12-31-2026'); eq(r.date, '2026-12-31'); eq(r.description, 'Landers'); eq(r.invalidDate, null);
});
test('a valid ISO date (YYYY-MM-DD) is used and removed from the note', () => {
  const r = parse('500 landers 2026-12-31'); eq(r.date, '2026-12-31'); eq(r.description, 'Landers'); eq(r.invalidDate, null);
});
test('an invalid date (month 13) is reported and kept out of the note', () => {
  const r = parse('500 landers 13-40-2026'); eq(r.invalidDate, '13-40-2026'); eq(r.description, 'Landers'); eq(r.date, '2026-12-29');
});
test('a two-digit year is reported as an invalid date', () => eq(parse('500 landers 12-31-26').invalidDate, '12-31-26'));
test('a date in the future is accepted (the form shows it)', () => eq(parse('500 landers 01-01-2027').date, '2027-01-01'));

console.log('\nquick entry: payment sources and card words');
test('"500 landers gcash" uses GCash', () => eq(parse('500 landers gcash').paymentSource!.id, 'a2'));
test('"500 landers bpi cc" uses BPI with no ambiguity and no "cc" in the note', () => {
  const r = parse('500 landers bpi cc');
  eq(r.paymentSource!.id, 'k1'); eq(r.ambiguousWord, null); eq(r.description, 'Landers');
});
test('"500 landers cc" with two cards asks which card (ambiguous) and keeps "cc" out of the note', () => {
  const r = parse('500 landers cc');
  eq(r.ambiguousWord, 'cc'); eq(r.paymentSource!.kind, 'card'); eq(r.description, 'Landers');
});
test('"500 landers cc" with one card uses that card without asking', () => {
  const r = parse('500 landers cc', oneCard);
  eq(r.paymentSource!.id, 'k1'); eq(r.paymentSource!.kind, 'card'); eq(r.ambiguousWord, null); eq(r.description, 'Landers');
});
test('"500 landers gcash cc" asks, since a card hint sits next to an account', () => eq(parse('500 landers gcash cc').ambiguousWord, 'cc'));
test('"500 bdo gcash" names two accounts: asks which one, does not put "gcash" in the note', () => {
  const r = parse('500 bdo gcash');
  eq(r.ambiguousWord, 'gcash'); eq(r.description, '');
});
test('"cc" with no cards at all stays in the note (nothing to match)', () => {
  const noCards: QuickEntryContext = { ...ctx, cards: [] };
  eq(parse('500 landers cc', noCards).description, 'Landers Cc');
});

console.log('\nquick entry: budget JAR');
test('with no Budget JAR, the draft has no JAR and no category', () => {
  const r = parse('500 landers', { ...ctx, budgetJar: null });
  eq(r.jarId, null); eq(r.needsJar, true); eq(r.categoryId, null);
});

finish('parser-and-money.test.ts');
