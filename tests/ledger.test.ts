// Money-flow tests for the transaction layer (src/db.ts and src/undo.ts).
// Run with: npm test
import '../src/history';
import * as D from '../src/db';
import {
  resetData, createAccount, createCard, createDebtPerson, createJar, addIncome, addExpense, updateExpense, updateIncome,
  payCard, settleDebtTransactions, addTransfer, addAllocation, archiveJar, restoreJar, setBudgetJar, unpaidCharges,
  debtPeople, debtTotals, monthSpend, categories, deleteTransaction, cards, UNALLOC, transactions,
} from '../src/db';
import { deleteWithUndo, undoDelete, getPendingUndo } from '../src/undo';
import {
  test, eq, throws, invariants, finish, q, one, accBal, acc, cardId, jarId, jarBal, personId, personBal,
  NEW_ITEM_COLOR, txIdWhere,
} from './helpers';

const M = '2026-12';
const D1 = '2026-12-10';
const catId = (name: string) => q<{ id: string }>('SELECT id FROM categories WHERE name = ?', [name])[0].id;
const spent = (name: string) => categories(M).find((c) => c.name === name)!.spent;
const unpaid = (card: string) => cards().find((c) => c.id === card)!.unpaid;

resetData();
createAccount('BDO', 1000000, '2026-11-01', NEW_ITEM_COLOR);  // opening ₱10,000.00
createAccount('GCash', 0, '2026-11-01', NEW_ITEM_COLOR);
createAccount('Cash', 0, '2026-11-01', NEW_ITEM_COLOR);
createCard('BPI Card', 15, NEW_ITEM_COLOR);
createCard('Metro Card', 25, NEW_ITEM_COLOR);
createJar({ name: 'Savings', type: 'rollover', target: 500000, isBudget: false, month: M });
createJar({ name: 'Bills', type: 'fixed', target: 0, isBudget: false, month: M });
createJar({ name: 'Old Fund', type: 'rollover', target: 0, isBudget: false, month: M });
createDebtPerson('Ana');
createDebtPerson('Ben');

const BDO = acc('BDO'), GC = acc('GCash'), CASH = acc('Cash');
const BPI = cardId('BPI Card'), METRO = cardId('Metro Card');
const MON = jarId('Monthly Expenses'), SAV = jarId('Savings'), BILLS = jarId('Bills'), OLD = jarId('Old Fund');
const ANA = personId('Ana'), BEN = personId('Ben');
const base = { date: D1, description: 'x', categoryId: null, accountId: null, cardId: null, debtJarId: null, paidByPerson: false } as const;
const exp = (o: Partial<D.ExpenseInput> & { amount: number }) => ({ ...base, jarId: MON, ...o }) as D.ExpenseInput;

console.log('\nOpening balances and accounts');
test('opening balance posts to Unallocated Funds', () => {
  eq(accBal('BDO'), 1000000); eq(jarBal(UNALLOC), 1000000); invariants('opening');
});
test('an opening balance of zero creates no transaction', () => {
  eq(one<{ n: number }>("SELECT COUNT(*) n FROM transactions WHERE kind='opening' AND account_id=?", [GC])!.n, 0);
});
test('a negative opening balance is recorded as negative', () => {
  createAccount('Overdrawn', -5000, '2026-11-01', NEW_ITEM_COLOR);
  eq(accBal('Overdrawn'), -5000); invariants('negative opening');
});
test('account name is required', () => throws(() => createAccount('   ', 0, D1, NEW_ITEM_COLOR), 'Enter a name'));
test('account color must come from the palette', () => throws(() => createAccount('Z', 0, D1, 'nope' as any), 'Choose a color'));

console.log('\nIncome');
test('income with no allocation goes entirely to Unallocated Funds', () => {
  const u0 = jarBal(UNALLOC);
  addIncome({ date: D1, description: 'Salary', accountId: BDO, amount: 100000, allocations: [] });
  eq(accBal('BDO'), 1100000); eq(jarBal(UNALLOC), u0 + 100000); invariants('income');
});
test('income split across JARs, remainder to Unallocated', () => {
  const u0 = jarBal(UNALLOC);
  addIncome({ date: D1, description: 'Freelance', accountId: BDO, amount: 50000,
    allocations: [{ jarId: SAV, amount: 30000 }, { jarId: MON, amount: 20000 }] });
  eq(jarBal(SAV), 30000); eq(jarBal(MON), 20000); eq(jarBal(UNALLOC), u0); invariants('split');
});
test('allocations equal to the income leave Unallocated unchanged', () => {
  const u0 = jarBal(UNALLOC);
  addIncome({ date: D1, description: 'Split', accountId: BDO, amount: 1000, allocations: [{ jarId: BILLS, amount: 1000 }] });
  eq(jarBal(UNALLOC), u0); eq(jarBal(BILLS), 1000); invariants('exact split');
});
test('allocations above the income are rejected', () => throws(() => addIncome({ date: D1, description: 'Bad', accountId: BDO,
  amount: 1000, allocations: [{ jarId: BILLS, amount: 1001 }] }), 'add up to more'));
test('two allocations that together exceed the income are rejected', () => throws(() => addIncome({ date: D1, description: 'Bad',
  accountId: BDO, amount: 1000, allocations: [{ jarId: BILLS, amount: 600 }, { jarId: SAV, amount: 500 }] }), 'add up to more'));
test('zero income is rejected', () => throws(() => addIncome({ date: D1, description: 'z', accountId: BDO, amount: 0, allocations: [] }), 'above zero'));
test('negative income is rejected', () => throws(() => addIncome({ date: D1, description: 'z', accountId: BDO, amount: -100, allocations: [] }), 'above zero'));
test('income cannot be allocated to a Debt JAR', () => throws(() => addIncome({ date: D1, description: 'z', accountId: BDO,
  amount: 100, allocations: [{ jarId: ANA, amount: 100 }] }), 'Debt payment'));
test('a negative allocation is rejected and does not move money out of a JAR', () => {
  const before = jarBal(BILLS);
  throws(() => addIncome({ date: D1, description: 'Neg', accountId: BDO, amount: 1000, allocations: [{ jarId: BILLS, amount: -500 }] }),
    'cannot be negative');
  eq(jarBal(BILLS), before); invariants('negative allocation');
});
test('a zero allocation is accepted and posts nothing to that JAR', () => {
  addIncome({ date: D1, description: 'Zero alloc', accountId: BDO, amount: 500, allocations: [{ jarId: BILLS, amount: 0 }] });
  invariants('zero allocation');
});
test('income cannot be allocated to an archived JAR', () => {
  archiveJar(OLD, M);
  throws(() => addIncome({ date: D1, description: 'Into old', accountId: BDO, amount: 100,
    allocations: [{ jarId: OLD, amount: 100 }] }), 'archived');
  invariants('archived allocation');
});

console.log('\nExpenses from accounts');
test('account expense lowers the account and its JAR, and counts in the budget and category', () => {
  const a0 = accBal('BDO'), j0 = jarBal(MON);
  addExpense(exp({ amount: 25050, accountId: BDO, categoryId: catId('Grocery'), description: 'Landers' }));
  eq(accBal('BDO'), a0 - 25050); eq(jarBal(MON), j0 - 25050); eq(spent('Grocery'), 25050); invariants('account expense');
});
test('an expense larger than the balance is allowed and the account goes negative', () => {
  addExpense(exp({ amount: 999999999, accountId: GC, description: 'Huge' }));
  eq(accBal('GCash'), -999999999); invariants('negative account');
});
test('expense with neither an account nor a card (and not paid by a person) is rejected', () =>
  throws(() => addExpense(exp({ amount: 100 })), 'Choose either'));
test('expense with both an account and a card is rejected', () =>
  throws(() => addExpense(exp({ amount: 100, accountId: BDO, cardId: BPI })), 'Choose either'));
test('zero expense is rejected', () => throws(() => addExpense(exp({ amount: 0, accountId: BDO })), 'above zero'));
test('negative expense is rejected', () => throws(() => addExpense(exp({ amount: -500, accountId: BDO })), 'above zero'));
test('a category on a non-budget JAR is rejected', () =>
  throws(() => addExpense(exp({ amount: 100, accountId: BDO, jarId: SAV, categoryId: catId('Gas') })), 'Categories can only'));
test('a Debt JAR cannot be used as the regular expense JAR', () => {
  throws(() => addExpense(exp({ amount: 100, accountId: BDO, jarId: ANA })), 'regular expense JAR');
  invariants('debt jar as regular jar');
});
test('an expense cannot be posted to an archived JAR', () =>
  throws(() => addExpense(exp({ amount: 100, accountId: BDO, jarId: OLD, description: 'into old' })), 'archived'));
test('expense paid by a person without choosing the person is rejected', () =>
  throws(() => addExpense(exp({ amount: 100, paidByPerson: true })), 'Choose the person'));
test('expense paid by a person that also names an account is rejected', () =>
  throws(() => addExpense(exp({ amount: 100, paidByPerson: true, debtJarId: ANA, accountId: BDO })), 'cannot use'));
test('expense for an unknown person is rejected', () =>
  throws(() => addExpense(exp({ amount: 100, accountId: BDO, debtJarId: 'nope' })), 'active Debt JAR'));

console.log('\nCredit cards and card payments');
let chargeA = '', chargeB = '';
test('a card purchase moves no balance but counts in the budget and category', () => {
  const a0 = accBal('BDO'), j0 = jarBal(MON), u0 = unpaid(BPI);
  addExpense(exp({ amount: 50000, cardId: BPI, categoryId: catId('Electricity'), description: 'Meralco' }));
  eq(accBal('BDO'), a0); eq(jarBal(MON), j0); eq(unpaid(BPI), u0 + 50000); eq(spent('Electricity'), 50000);
  chargeA = txIdWhere("SELECT id FROM transactions WHERE description='Meralco' AND deleted=0"); invariants('card purchase');
});
test('a charge on a second card is tracked separately', () => {
  addExpense(exp({ amount: 20000, cardId: METRO, description: 'Mall' }));
  chargeB = txIdWhere("SELECT id FROM transactions WHERE description='Mall' AND deleted=0");
  eq(unpaid(METRO), 20000); invariants('second card');
});
test('a card purchase dated last month counts last month, not this one', () => {
  addExpense({ ...exp({ amount: 777, cardId: BPI, description: 'Old' }), date: '2026-11-20' });
  eq(monthSpend('2026-11', MON), 777); invariants('last month');
});
test('card payment with no charges selected is rejected', () =>
  throws(() => payCard({ date: D1, accountId: GC, cardId: BPI, chargeIds: [] }), 'Select at least one'));
test('card payment with an unknown charge is rejected', () =>
  throws(() => payCard({ date: D1, accountId: GC, cardId: BPI, chargeIds: ['nope'] }), 'Select at least one'));
test('a charge from a different card cannot be paid with this card', () =>
  throws(() => payCard({ date: D1, accountId: GC, cardId: BPI, chargeIds: [chargeB] }), 'Select at least one'));
test('paying one charge reduces the account and the charge JAR by that amount only', () => {
  const g0 = accBal('GCash'), m0 = jarBal(MON), u0 = unpaid(BPI);
  payCard({ date: D1, accountId: GC, cardId: BPI, chargeIds: [chargeA] });
  eq(accBal('GCash'), g0 - 50000); eq(jarBal(MON), m0 - 50000); eq(unpaid(BPI), u0 - 50000); invariants('pay one');
});
test('a paid charge cannot be paid again', () =>
  throws(() => payCard({ date: D1, accountId: GC, cardId: BPI, chargeIds: [chargeA] }), 'Select at least one'));
test('a paid charge cannot be deleted directly', () => throws(() => deleteTransaction(chargeA), 'already paid'));
test('a paid charge cannot be edited', () =>
  throws(() => updateExpense(chargeA, exp({ amount: 1, cardId: BPI })), 'already paid'));
test('deleting the card payment returns the charge to unpaid and reverses the cash', () => {
  const payment = txIdWhere("SELECT id FROM transactions WHERE kind='card_payment' AND deleted=0");
  const g0 = accBal('GCash'), u0 = unpaid(BPI);
  deleteTransaction(payment);
  eq(accBal('GCash'), g0 + 50000); eq(unpaid(BPI), u0 + 50000); invariants('delete payment');
});
test('a charge can be edited again after its payment is deleted', () => {
  updateExpense(chargeA, exp({ amount: 52000, cardId: BPI, categoryId: catId('Electricity'), description: 'Meralco' }));
  invariants('edit charge');
});
test('switching a card charge to an account expense takes it off the card', () => {
  const u0 = unpaid(BPI);
  updateExpense(chargeA, exp({ amount: 52000, accountId: BDO, categoryId: catId('Electricity'), description: 'Meralco' }));
  eq(unpaid(BPI), u0 - 52000); invariants('card to account');
});
test('switching it back to a card charge puts it back on the card', () => {
  const u0 = unpaid(BPI);
  updateExpense(chargeA, exp({ amount: 52000, cardId: BPI, categoryId: catId('Electricity'), description: 'Meralco' }));
  eq(unpaid(BPI), u0 + 52000); invariants('account to card');
});
test('a card payment from an account can make that account negative', () => {
  payCard({ date: D1, accountId: CASH, cardId: BPI, chargeIds: [chargeA] });
  eq(accBal('Cash'), -52000); invariants('negative card payment');
});
test('deleting that card payment restores the cash', () => {
  const payment = txIdWhere("SELECT id FROM transactions WHERE kind='card_payment' AND deleted=0 AND account_id=?", [CASH]);
  deleteTransaction(payment); eq(accBal('Cash'), 0); invariants('delete cash payment');
});
test('paying the charge again from BDO works after the earlier payment was deleted', () => {
  payCard({ date: D1, accountId: BDO, cardId: BPI, chargeIds: [chargeA] });
  invariants('repay');
});

console.log('\nPeople: paid by a person, card charges for a person, settlements');
test('an expense paid by Ana moves no cash but raises what the household owes her', () => {
  const a0 = accBal('BDO');
  addExpense(exp({ amount: 12000, paidByPerson: true, debtJarId: ANA, categoryId: catId('Grocery'), description: 'Ana groceries' }));
  eq(accBal('BDO'), a0); eq(personBal('Ana'), 12000); eq(debtTotals().you_owe, 12000); invariants('paid by Ana');
});
test('settling that from BDO pays Ana back and clears her balance', () => {
  const tx = txIdWhere("SELECT id FROM transactions WHERE paid_by_person=1 AND debt_paid_tx_id IS NULL AND deleted=0");
  const a0 = accBal('BDO');
  settleDebtTransactions({ date: D1, accountId: BDO, debtJarId: ANA, transactionIds: [tx] });
  eq(accBal('BDO'), a0 - 12000); eq(personBal('Ana'), 0); invariants('settle out');
});
test('an account expense for Ana means she owes you that amount', () => {
  addExpense(exp({ amount: 5000, accountId: BDO, debtJarId: ANA, description: 'Ana lunch' }));
  eq(personBal('Ana'), -5000); eq(debtTotals().owed_to_you >= 5000, true); invariants('account for Ana');
});
test('a card charge for Ana does not change her balance until the card is paid', () => {
  addExpense(exp({ amount: 3000, cardId: BPI, debtJarId: ANA, description: 'Ana card' }));
  eq(personBal('Ana'), -5000);
  eq(debtPeople('2026-12').find((p) => p.name === 'Ana')!.unpaid_card_charges, 3000); invariants('card for Ana');
});
test('paying Ana\'s card charge moves her balance and makes the item settleable', () => {
  const c = unpaidCharges(BPI).find((x) => x.debt_jar_id === ANA)!;
  payCard({ date: D1, accountId: GC, cardId: BPI, chargeIds: [c.id] });
  eq(personBal('Ana'), -8000); invariants('pay Ana card');
});
test('settling all of Ana\'s items at once pays out the net and clears her balance', () => {
  const ids = q<{ id: string }>("SELECT id FROM transactions WHERE debt_jar_id=? AND kind='expense' AND debt_paid_tx_id IS NULL AND deleted=0", [ANA]).map((r) => r.id);
  const g0 = accBal('GCash');
  settleDebtTransactions({ date: D1, accountId: GC, debtJarId: ANA, transactionIds: ids });
  eq(accBal('GCash'), g0 + 8000); eq(personBal('Ana'), 0); invariants('settle in');
});
test('a paid card charge for Ana can only be undone after its settlement is deleted', () => {
  const settlement = txIdWhere("SELECT id FROM transactions WHERE kind='debt_payment_in' AND deleted=0");
  const paidCharge = txIdWhere("SELECT id FROM transactions WHERE card_id=? AND debt_jar_id=? AND paid_tx_id IS NOT NULL AND deleted=0", [BPI, ANA]);
  throws(() => deleteTransaction(paidCharge), 'already paid');
  deleteTransaction(settlement); eq(personBal('Ana'), -8000); invariants('delete settlement');
});
test('a mixed settlement goes out from the account when the net is owed by you', () => {
  addExpense(exp({ amount: 10000, paidByPerson: true, debtJarId: ANA, description: 'Ana pays' }));
  eq(personBal('Ana'), 2000);
  const ids = q<{ id: string }>("SELECT id FROM transactions WHERE debt_jar_id=? AND kind='expense' AND debt_paid_tx_id IS NULL AND deleted=0", [ANA]).map((r) => r.id);
  throws(() => settleDebtTransactions({ date: D1, accountId: null, debtJarId: ANA, transactionIds: ids }), 'account');
  const b0 = accBal('BDO');
  settleDebtTransactions({ date: D1, accountId: BDO, debtJarId: ANA, transactionIds: ids });
  eq(accBal('BDO'), b0 - 2000); eq(personBal('Ana'), 0); invariants('mixed settle');
});
test('an offset of equal and opposite items moves no money', () => {
  addExpense(exp({ amount: 4000, accountId: BDO, debtJarId: BEN, description: 'Ben a' }));
  addExpense(exp({ amount: 4000, paidByPerson: true, debtJarId: BEN, description: 'Ben b' }));
  eq(personBal('Ben'), 0);
  const ids = q<{ id: string }>("SELECT id FROM transactions WHERE debt_jar_id=? AND debt_paid_tx_id IS NULL AND kind='expense' AND deleted=0", [BEN]).map((r) => r.id);
  const b0 = accBal('BDO'), u0 = jarBal(UNALLOC);
  settleDebtTransactions({ date: D1, accountId: null, debtJarId: BEN, transactionIds: ids });
  eq(accBal('BDO'), b0); eq(jarBal(UNALLOC), u0); eq(personBal('Ben'), 0); invariants('offset');
});
test('settling a subset may go past the person\'s balance, which then goes negative (allowed by PRD)', () => {
  // Ben's balance is 0. Pay out one of two unpaid items on his side, leaving the other one unsettled.
  addExpense(exp({ amount: 100, paidByPerson: true, debtJarId: BEN, description: 'Ben p1' }));
  addExpense(exp({ amount: 100, accountId: BDO, debtJarId: BEN, description: 'Ben r1' }));
  const sent = txIdWhere("SELECT id FROM transactions WHERE debt_jar_id=? AND description='Ben p1' AND deleted=0", [BEN]);
  settleDebtTransactions({ date: D1, accountId: BDO, debtJarId: BEN, transactionIds: [sent] });
  eq(personBal('Ben'), -100); invariants('subset settle');
  const received = txIdWhere("SELECT id FROM transactions WHERE debt_jar_id=? AND description='Ben r1' AND deleted=0", [BEN]);
  settleDebtTransactions({ date: D1, accountId: BDO, debtJarId: BEN, transactionIds: [received] });
  eq(personBal('Ben'), 0); invariants('clear Ben');
});
test('settling with no items selected is rejected', () =>
  throws(() => settleDebtTransactions({ date: D1, accountId: BDO, debtJarId: ANA, transactionIds: [] }), 'Select one or more'));
test('settling with the same item twice is rejected', () => {
  addExpense(exp({ amount: 900, paidByPerson: true, debtJarId: ANA, description: 'dup' }));
  const id = txIdWhere("SELECT id FROM transactions WHERE debt_jar_id=? AND debt_paid_tx_id IS NULL AND deleted=0", [ANA]);
  throws(() => settleDebtTransactions({ date: D1, accountId: BDO, debtJarId: ANA, transactionIds: [id, id] }), 'Select one or more');
});
test('settling an item that was already settled is rejected', () => {
  const paid = txIdWhere("SELECT id FROM transactions WHERE debt_paid_tx_id IS NOT NULL AND kind='expense' AND deleted=0");
  throws(() => settleDebtTransactions({ date: D1, accountId: BDO, debtJarId: ANA, transactionIds: [paid] }), 'already been paid');
});
test('an item belonging to Ana cannot be settled under Ben', () => {
  const id = txIdWhere("SELECT id FROM transactions WHERE debt_jar_id=? AND debt_paid_tx_id IS NULL AND deleted=0", [ANA]);
  throws(() => settleDebtTransactions({ date: D1, accountId: BDO, debtJarId: BEN, transactionIds: [id] }), 'not ready');
});
test('a partial settlement leaves the other items unpaid', () => {
  addExpense(exp({ amount: 100, paidByPerson: true, debtJarId: ANA, description: 'p1' }));
  addExpense(exp({ amount: 200, paidByPerson: true, debtJarId: ANA, description: 'p2' }));
  const p1 = txIdWhere("SELECT id FROM transactions WHERE debt_jar_id=? AND description='p1' AND deleted=0", [ANA]);
  const before = personBal('Ana');
  settleDebtTransactions({ date: D1, accountId: BDO, debtJarId: ANA, transactionIds: [p1] });
  eq(personBal('Ana'), before - 100); invariants('partial');
});
test('a person with an open balance cannot be archived', () => throws(() => archiveJar(ANA, M), 'Settle this person'));
test('a Debt JAR cannot receive a cash allocation', () =>
  throws(() => addAllocation({ date: D1, accountId: BDO, fromJar: MON, toJar: ANA, amount: 1 }), 'Debt'));
test('a Debt JAR cannot be the source of a transfer', () =>
  throws(() => addTransfer({ date: D1, description: '', fromId: BDO, toId: GC, jarId: ANA, amount: 1 }), 'Debt'));

console.log('\nTransfers and moves between JARs');
test('a transfer between accounts keeps total cash unchanged', () => {
  const before = accBal('BDO') + accBal('GCash');
  addTransfer({ date: D1, description: 'to gcash', fromId: BDO, toId: GC, jarId: SAV, amount: 7000 });
  eq(accBal('BDO') + accBal('GCash'), before); invariants('transfer');
});
test('a transfer to the same account is rejected', () =>
  throws(() => addTransfer({ date: D1, description: '', fromId: BDO, toId: BDO, jarId: SAV, amount: 1 }), 'two different'));
test('a transfer of zero is rejected', () =>
  throws(() => addTransfer({ date: D1, description: '', fromId: BDO, toId: GC, jarId: SAV, amount: 0 }), 'above zero'));
test('a transfer draws only from the chosen JAR', () => {
  const s0 = jarBal(SAV), m0 = jarBal(MON);
  addTransfer({ date: D1, description: 'pick', fromId: BDO, toId: GC, jarId: MON, amount: 1000 });
  eq(jarBal(SAV), s0); eq(jarBal(MON), m0); invariants('pick JAR');
});
test('moving money between JARs inside one account leaves the account balance alone', () => {
  const a0 = accBal('BDO'), s0 = jarBal(SAV), b0 = jarBal(BILLS);
  addAllocation({ date: D1, accountId: BDO, fromJar: SAV, toJar: BILLS, amount: 3000 });
  eq(accBal('BDO'), a0); eq(jarBal(SAV), s0 - 3000); eq(jarBal(BILLS), b0 + 3000); invariants('move');
});
test('moving a JAR to itself is rejected', () =>
  throws(() => addAllocation({ date: D1, accountId: BDO, fromJar: SAV, toJar: SAV, amount: 1 }), 'two different'));
test('a move into an archived JAR is rejected', () =>
  throws(() => addAllocation({ date: D1, accountId: BDO, fromJar: SAV, toJar: OLD, amount: 1 }), 'archived'));
test('a move may leave a JAR negative (allowed)', () => {
  addAllocation({ date: D1, accountId: GC, fromJar: BILLS, toJar: SAV, amount: 999999 }); invariants('negative JAR');
});

console.log('\nEditing and deleting');
test('editing an income changes its allocations and totals', () => {
  const id = txIdWhere("SELECT id FROM transactions WHERE kind='income' AND description='Freelance' AND deleted=0");
  const s0 = jarBal(SAV);
  updateIncome(id, { date: D1, description: 'Freelance', accountId: BDO, amount: 50000, allocations: [{ jarId: SAV, amount: 10000 }] });
  eq(jarBal(SAV), s0 - 30000 + 10000); invariants('edit income');
});
test('a deleted income cannot be edited, so its money cannot come back', () => {
  const id = txIdWhere("SELECT id FROM transactions WHERE kind='income' AND description='Split' AND deleted=0");
  deleteTransaction(id);
  throws(() => updateIncome(id, { date: D1, description: 'Split', accountId: BDO, amount: 1000, allocations: [] }), 'no longer exists');
  invariants('edit deleted income');
});
test('a deleted expense cannot be edited, so its postings cannot come back', () => {
  const id = txIdWhere("SELECT id FROM transactions WHERE description='Huge' AND deleted=0");
  deleteTransaction(id);
  throws(() => updateExpense(id, exp({ amount: 5, accountId: GC, description: 'Huge' })), 'no longer exists');
  invariants('edit deleted expense');
});
test('a settled person-paid expense is locked against editing', () => {
  const id = txIdWhere("SELECT id FROM transactions WHERE description='Ana groceries' AND deleted=0");
  throws(() => updateExpense(id, exp({ amount: 1, accountId: BDO, debtJarId: ANA })), 'already paid');
});
test('an old expense in a JAR that is now archived can only be saved into an active JAR', () => {
  createJar({ name: 'Later', type: 'rollover', target: 0, isBudget: false, month: M });
  const later = jarId('Later');
  addExpense(exp({ amount: 500, accountId: BDO, jarId: later, description: 'Later expense' }));
  const e = txIdWhere("SELECT id FROM transactions WHERE description='Later expense' AND deleted=0");
  addAllocation({ date: D1, accountId: BDO, fromJar: SAV, toJar: later, amount: 500 });   // brings the JAR back to zero
  archiveJar(later, M);
  throws(() => updateExpense(e, exp({ amount: 500, accountId: BDO, jarId: later, description: 'Later expense' })), 'archived');
  updateExpense(e, exp({ amount: 500, accountId: BDO, jarId: BILLS, description: 'Later expense' }));
  eq(one<{ jar_id: string }>('SELECT jar_id FROM transactions WHERE id=?', [e])!.jar_id, BILLS);
  invariants('old expense re-filed');
});
test('deleting income reverses its cash and JAR effect', () => {
  addIncome({ date: D1, description: 'Gift', accountId: CASH, amount: 4000, allocations: [{ jarId: BILLS, amount: 1000 }] });
  const id = txIdWhere("SELECT id FROM transactions WHERE description='Gift' AND deleted=0");
  const c0 = accBal('Cash'), u0 = jarBal(UNALLOC), b0 = jarBal(BILLS);
  deleteTransaction(id);
  eq(accBal('Cash'), c0 - 4000); eq(jarBal(UNALLOC), u0 - 3000); eq(jarBal(BILLS), b0 - 1000); invariants('delete income');
});

console.log('\nJAR archive, restore and the Budget JAR');
test('a JAR with money in it cannot be archived', () => throws(() => archiveJar(BILLS, M), 'zero before archiving'));
test('a JAR with an unpaid card charge cannot be archived, even with a zero balance', () => {
  const card = createJar({ name: 'Cardy', type: 'rollover', target: 0, isBudget: false, month: M });
  const cardyId = jarId('Cardy');
  addExpense(exp({ amount: 300, cardId: BPI, jarId: cardyId, description: 'cardy charge' }));
  throws(() => archiveJar(cardyId, M), 'unpaid card charges');
  invariants('cardy');
});
test('an empty JAR can be archived and restored', () => {
  restoreJar(OLD, M);   // it was archived for the earlier checks
  archiveJar(OLD, M);
  eq(D.jars(M).some((j) => j.name === 'Old Fund'), false, 'archived JAR listed');
  restoreJar(OLD, M); eq(D.jars(M).some((j) => j.name === 'Old Fund'), true, 'restored JAR missing');
  invariants('archive round trip');
});
test('the Budget JAR cannot be archived, even when it is empty', () => {
  // Monthly Expenses has money in it, so it fails on the balance first. Make an empty JAR the Budget JAR to reach the budget rule.
  setBudgetJar(OLD, M);
  throws(() => archiveJar(OLD, M), 'Choose another active JAR');
  setBudgetJar(MON, M);
  invariants('budget rule');
});
test('the Budget JAR with money in it cannot be archived either', () => throws(() => archiveJar(MON, M), 'zero before archiving'));
test('restoring an active JAR is rejected', () => throws(() => restoreJar(SAV, M), 'already active'));
test('switching the Budget JAR moves the budget to the new JAR only', () => {
  setBudgetJar(SAV, M);
  eq(q<{ is_budget: number }>('SELECT is_budget FROM jars WHERE id=?', [MON])[0].is_budget, 0);
  setBudgetJar(MON, M); invariants('budget JAR');
});

console.log('\nUndo');
test('undo within the window restores a deleted expense exactly', () => {
  addExpense(exp({ amount: 1234, accountId: BDO, description: 'Undo me' }));
  const id = txIdWhere("SELECT id FROM transactions WHERE description='Undo me' AND deleted=0");
  const b0 = accBal('BDO');
  deleteWithUndo(id, 'Undo me');
  eq(accBal('BDO'), b0 + 1234);
  undoDelete();
  eq(accBal('BDO'), b0); eq(getPendingUndo(), null); invariants('undo expense');
});
test('undo of a card payment is refused after its charge was paid again, and changes nothing', () => {
  addExpense(exp({ amount: 8888, cardId: BPI, description: 'Double' }));
  const charge = txIdWhere("SELECT id FROM transactions WHERE description='Double' AND deleted=0");
  const g0 = accBal('GCash');
  payCard({ date: D1, accountId: GC, cardId: BPI, chargeIds: [charge] });
  const first = txIdWhere('SELECT paid_tx_id AS id FROM transactions WHERE id=?', [charge]);
  deleteWithUndo(first, 'Card payment');                     // charge unpaid again, cash returned
  eq(accBal('GCash'), g0);
  payCard({ date: D1, accountId: GC, cardId: BPI, chargeIds: [charge] });   // paid again inside the window
  eq(accBal('GCash'), g0 - 8888);
  const message = throws(() => undoDelete(), 'Nothing was changed');
  if (!message) throw new Error('no message');
  eq(accBal('GCash'), g0 - 8888, 'GCash after refused undo (double deduction would show g0 - 17776)');
  invariants('refused undo');
});
test('undo of a deleted card payment still works when nothing changed in between', () => {
  const u0 = unpaid(METRO);
  addExpense(exp({ amount: 555, cardId: METRO, description: 'Clean undo' }));
  const charge = txIdWhere("SELECT id FROM transactions WHERE description='Clean undo' AND deleted=0");
  const g0 = accBal('GCash');
  payCard({ date: D1, accountId: GC, cardId: METRO, chargeIds: [charge] });
  const payment = txIdWhere('SELECT paid_tx_id AS id FROM transactions WHERE id=?', [charge]);
  deleteWithUndo(payment, 'Card payment');
  undoDelete();
  eq(accBal('GCash'), g0 - 555); eq(unpaid(METRO), u0); invariants('clean undo card payment');  // the payment is back, so the charge is paid again
});
test('deleting a debt offset puts its items back to unpaid', () => {
  const offset = one<{ id: string }>("SELECT id FROM transactions WHERE kind='debt_offset' AND deleted=0 ORDER BY rowid DESC LIMIT 1");
  if (!offset) throw new Error('no offset in the test data');
  const before = personBal('Ben');
  deleteTransaction(offset.id);
  eq(personBal('Ben'), before); invariants('delete offset');
});

finish('ledger.test.ts');
