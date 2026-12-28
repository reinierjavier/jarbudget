import { useMemo, useState } from 'react';
import DateTimePicker, { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { Alert, Modal, Platform, Pressable, Text, TextInput, View } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  accounts, addAllocation, addExpense, addIncome, addTransfer, cards, categories, createAccount, createCard,
  createDebtPerson, createJar, debtPeople, getTransaction, jars, payCard, portions, saveCategoryBudget,
  settleDebtTransactions,
  unpaidCharges, unpaidDebtTransactions,
  transactionSuggestions, updateExpense, updateIncome, UNALLOC,
} from '../../src/db';
import { useQuery } from '../../src/store';
import { fmt, isoOf, parseDate, parseMoney, thisMonth, today, toDisplay } from '../../src/money';
import { Btn, Card, Chip, Chips, Field, InlineField, Screen, Txt, useC } from '../../src/ui';

const TITLES: Record<string, string> = {
  income: 'Income', expense: 'Expense', transfer: 'Transfer', allocate: 'Transfer',
  account: 'New account', debt: 'Add person', 'debt-payment': 'Debt payment', jar: 'New JAR',
  category: 'Category budget', card: 'New credit card', 'pay-card': 'Pay card',
};

// Strict parse for saving: blank means zero, anything else must be a valid amount.
const money = (s: string) => {
  if (!s.trim()) return 0;
  const v = parseMoney(s);
  if (v === null) throw new Error('Enter an amount like 1,234.50.');
  return v;
};
// Lenient parse for live totals on screen.
const live = (s: string) => (s.trim() ? parseMoney(s) ?? 0 : 0);
const toInput = (c: number) => (c / 100).toFixed(2);
const need = (ok: unknown, msg: string) => {
  if (!ok) throw new Error(msg);
};

function AccountDropdown({
  label,
  items,
  value,
  onChange,
  placeholder = 'Choose an account',
  inline = false,
}: {
  label: string;
  items: { id: string; name: string; section?: string }[];
  value: string | null;
  onChange: (id: string) => void;
  placeholder?: string;
  // Inline puts the label on the same row, to the left of the dropdown.
  inline?: boolean;
}) {
  const c = useC();
  const [open, setOpen] = useState(false);
  const selected = items.find((item) => item.id === value);

  const trigger = (
    <Pressable
      onPress={() => setOpen(!open)}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${selected?.name ?? placeholder}`}
      accessibilityState={{ expanded: open }}
      style={({ pressed }) => ({
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'space-between',
        backgroundColor: c.bg,
        borderWidth: 1,
        borderColor: c.div,
        borderRadius: 10,
        padding: 12,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Txt>{selected?.name ?? placeholder}</Txt>
      <Txt sub>{open ? '⌃' : '⌄'}</Txt>
    </Pressable>
  );

  const list = open && (
    <View style={{ marginTop: 4, borderWidth: 1, borderColor: c.div, borderRadius: 10, overflow: 'hidden' }}>
      {items.length === 0 ? (
        <View style={{ padding: 12 }}>
          <Txt sub>No options available.</Txt>
        </View>
      ) : items.map((item, index) => (
        <View key={item.id}>
          {item.section && items[index - 1]?.section !== item.section && (
            <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: 4 }}>
              <Txt sub style={{ fontSize: 12, fontWeight: '600' }}>{item.section}</Txt>
            </View>
          )}
          <Pressable
            onPress={() => {
              onChange(item.id);
              setOpen(false);
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: item.id === value }}
            style={{ padding: 12, backgroundColor: c.surface, borderBottomWidth: index < items.length - 1 ? 1 : 0, borderBottomColor: c.div }}
          >
            <Txt>{item.name}</Txt>
          </Pressable>
        </View>
      ))}
    </View>
  );

  if (inline) {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', marginBottom: 12 }}>
        <Txt sub style={{ fontSize: 13, width: 110, paddingTop: 12 }}>{label}</Txt>
        <View style={{ flex: 1 }}>
          {trigger}
          {list}
        </View>
      </View>
    );
  }

  return (
    <View style={{ marginBottom: 12 }}>
      <Txt sub style={{ fontSize: 13, marginBottom: 4 }}>{label}</Txt>
      {trigger}
      {list}
    </View>
  );
}

function CheckboxMark({ checked, color, onAccent, size = 20 }: { checked: boolean; color: string; onAccent: string; size?: number }) {
  const c = useC();
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: 4,
        borderWidth: 1.5,
        borderColor: checked ? color : c.div,
        backgroundColor: checked ? color : 'transparent',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {checked && <Txt style={{ color: onAccent, fontSize: Math.round(size * 0.7), lineHeight: size - 2, fontWeight: '600' }}>✓</Txt>}
    </View>
  );
}

function ChargeCheckbox({
  date,
  description,
  amount,
  accessibilityLabel,
  checked,
  onPress,
  color,
  onAccent,
}: {
  date: string;
  description: string;
  amount: string;
  accessibilityLabel: string;
  checked: boolean;
  onPress: () => void;
  color: string;
  onAccent: string;
}) {
  const c = useC();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="checkbox"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked }}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 4 }}
    >
      <CheckboxMark checked={checked} color={color} onAccent={onAccent} size={14} />
      <Txt sub style={{ width: 48, fontSize: 13 }}>{date}</Txt>
      <Text numberOfLines={1} ellipsizeMode="tail" style={{ flex: 1, color: c.text, fontSize: 13 }}>
        {description}
      </Text>
      <Text style={{ color: c.text, fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{amount}</Text>
    </Pressable>
  );
}

export default function NewScreen() {
  const { kind = 'expense', month = thisMonth(), id, duplicate, card: cardParam, person: personParam } =
    useLocalSearchParams<{ kind: string; month?: string; id?: string; duplicate?: string; card?: string; person?: string }>();
  // Income and expense share one form: a tab row at the top switches between them.
  const routeKind = String(kind);
  const [entryType, setEntryType] = useState<'income' | 'expense'>(routeKind === 'income' ? 'income' : 'expense');
  const k = routeKind === 'income' || routeKind === 'expense' ? entryType : routeKind;
  const palette = useC();
  const editing = useMemo(() => (id ? getTransaction(id) : null), [id]);
  const duplicated = useMemo(() => (duplicate ? getTransaction(duplicate) : null), [duplicate]);
  const source = editing ?? duplicated;

  const accts = useQuery(() => accounts());
  const cardList = useQuery(() => cards());
  const js = useQuery(() => jars(month, Boolean(duplicate)), [month, duplicate]);
  const allDebtPeople = useQuery(() => debtPeople(month, true), [month]);
  const cats = useQuery(() => categories(month), [month]);
  const categoryEditing = k === 'category' && id ? cats.find((category) => category.id === id) : undefined;
  const charges = useQuery(() => (cardParam ? unpaidCharges(cardParam) : []), [cardParam]);

  const [name, setName] = useState(categoryEditing?.name ?? '');
  const [dueDay, setDueDay] = useState('');
  const [accountType, setAccountType] = useState<'account' | 'card'>('account');
  const [desc, setDesc] = useState(source?.description ?? '');
  const [suggestionsDismissed, setSuggestionsDismissed] = useState(false);
  const suggestions = useQuery(
    () => (k === 'income' || k === 'expense' ? transactionSuggestions(k, desc, id) : []),
    [k, desc, id],
  );
  const [amount, setAmount] = useState(
    source ? toInput(source.amount) : categoryEditing?.budget != null ? toInput(categoryEditing.budget) : '',
  );
  const [date, setDate] = useState(toDisplay(source?.date ?? today()));
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [dateDraft, setDateDraft] = useState(new Date());
  const [acct, setAcct] = useState<string | null>(source?.account_id ?? null);
  const [card, setCard] = useState<string | null>(source?.card_id ?? null);
  const [debtJarId, setDebtJarId] = useState<string | null>(source?.debt_jar_id ?? (k === 'debt-payment' ? personParam ?? null : null));
  const [paidByPerson, setPaidByPerson] = useState(source?.paid_by_person === 1);
  const debtTransactions = useQuery(
    () => (debtJarId ? unpaidDebtTransactions(debtJarId) : []),
    [debtJarId],
  );
  const [jar, setJar] = useState<string | null>(source?.jar_id ?? null);
  const [toJar, setToJar] = useState<string | null>(source?.to_jar_id ?? null);
  const [cat, setCat] = useState<string | null>(source?.category_id ?? null);
  const [type, setType] = useState<'rollover' | 'fixed'>('rollover');
  const [isBudget, setIsBudget] = useState(false);
  const [alloc, setAlloc] = useState<Record<string, string>>(
    Object.fromEntries((source?.allocations ?? []).map((a) => [a.jar_id, toInput(a.amount)])),
  );
  const [allocateOn, setAllocateOn] = useState((source?.allocations.length ?? 0) > 0);
  const [toAcct, setToAcct] = useState<string | null>(source?.to_account_id ?? null);
  // Transfer screen: move money between accounts, or between JARs in one account.
  const [transferMode, setTransferMode] = useState<'accounts' | 'jars'>(k === 'allocate' ? 'jars' : 'accounts');
  const jarTransfer = k === 'allocate' || (k === 'transfer' && transferMode === 'jars');
  const [picked, setPicked] = useState<Record<string, boolean>>({});

  // JARs held in the selected account (used by transfer and move-money forms).
  const parts = useQuery(() => (acct ? portions(acct) : []), [acct]);
  const partChips = parts.filter((part) => part.is_debt !== 1)
    .map((p) => ({ id: p.jar_id, name: `${p.name} ${fmt(p.amount)}` }));
  const sourceJar = source?.jar_id ? js.find((item) => item.id === source.jar_id) : undefined;
  if (sourceJar && !partChips.some((item) => item.id === sourceJar.id)) {
    partChips.push({ id: sourceJar.id, name: `${sourceJar.name} ${fmt(0)}` });
  }
  const jarChoices = js
    .filter((j) => j.is_debt !== 1 || j.id === source?.jar_id)
    .map((j) => ({ id: j.id, name: j.name }));
  const incomeJarChoices = js.filter((j) => j.id !== UNALLOC && (
    j.is_debt !== 1 || source?.allocations.some((allocation) => allocation.jar_id === j.id)
  ));
  const movableJarChoices = js.filter((j) => j.is_debt !== 1).map((j) => ({ id: j.id, name: j.name }));
  const chosenJar = js.find((j) => j.id === jar);
  const allocated = Object.values(alloc).reduce((s, v) => s + live(v), 0);
  const selected = charges.filter((c) => picked[c.id] !== false);
  const selectedTotal = selected.reduce((s, c) => s + c.amount, 0);
  const allChargesSelected = charges.length > 0 && selected.length === charges.length;
  const selectedDebtTransactions = debtTransactions.filter((transaction) => picked[transaction.id] !== false);
  const youOweTransactions = debtTransactions.filter((transaction) => transaction.direction === 'sent');
  const theyOweTransactions = debtTransactions.filter((transaction) => transaction.direction === 'received');
  const selectedDebtNet = selectedDebtTransactions.reduce(
    (sum, transaction) => sum + transaction.amount * (transaction.direction === 'sent' ? 1 : -1),
    0,
  );
  const selectedDebtPayment = Math.abs(selectedDebtNet);

  const debtPersonChoices = allDebtPeople
    .filter((person) => person.is_archived !== 1 || person.id === source?.debt_jar_id)
    .map((person) => ({ id: person.id, name: person.name }));
  const activeDebtPersonChoices = allDebtPeople
    .filter((person) => person.is_archived !== 1)
    .map((person) => ({ id: person.id, name: person.name }));
  const selectedDebtPerson = debtPersonChoices.find((person) => person.id === debtJarId);

  // The selected source determines whether the household or another person paid.
  const sourceItems = [
    ...accts.map((a) => ({ id: `a:${a.id}`, name: a.name, section: 'Accounts' })),
    ...cardList.map((c) => ({ id: `c:${c.id}`, name: c.name, section: 'Cards' })),
    ...debtPersonChoices.map((person) => ({
      id: `p:${person.id}`,
      name: `${person.name} · person`,
      section: 'Paid by a person',
    })),
  ];
  const sourceValue = paidByPerson && debtJarId
    ? `p:${debtJarId}`
    : acct ? `a:${acct}` : card ? `c:${card}` : null;
  const setSource = (v: string) => {
    if (v.startsWith('p:')) {
      setDebtJarId(v.slice(2));
      setPaidByPerson(true);
      setAcct(null);
      setCard(null);
    } else if (v.startsWith('c:')) {
      setCard(v.slice(2));
      setAcct(null);
      if (paidByPerson) setDebtJarId(null);
      setPaidByPerson(false);
    } else {
      setAcct(v.slice(2));
      setCard(null);
      if (paidByPerson) setDebtJarId(null);
      setPaidByPerson(false);
    }
  };

  const applySuggestion = (suggestion: (typeof suggestions)[number]) => {
    setDesc(suggestion.description);
    setSuggestionsDismissed(true);
    setAmount(toInput(suggestion.amount));
    if (k === 'income') {
      setAcct(accts.some((account) => account.id === suggestion.account_id) ? suggestion.account_id : null);
      setAlloc(Object.fromEntries(
        suggestion.allocations
          .filter((allocation) => incomeJarChoices.some((choice) => choice.id === allocation.jar_id))
          .map((allocation) => [allocation.jar_id, toInput(allocation.amount)]),
      ));
      setAllocateOn(suggestion.allocations.length > 0);
      return;
    }

    const suggestedJar = jarChoices.some((choice) => choice.id === suggestion.jar_id) ? suggestion.jar_id : null;
    const suggestedPerson = debtPersonChoices.some((person) => person.id === suggestion.debt_jar_id)
      ? suggestion.debt_jar_id
      : null;
    setJar(suggestedJar);
    setCat(
      suggestedJar && js.find((item) => item.id === suggestedJar)?.is_budget === 1
        && cats.some((category) => category.id === suggestion.category_id)
        ? suggestion.category_id
        : null,
    );
    setPaidByPerson(suggestion.paid_by_person === 1 && suggestedPerson !== null);
    setDebtJarId(suggestedPerson);
    setAcct(suggestion.paid_by_person === 1
      ? null
      : accts.some((account) => account.id === suggestion.account_id) ? suggestion.account_id : null);
    setCard(suggestion.paid_by_person === 1
      ? null
      : cardList.some((item) => item.id === suggestion.card_id) ? suggestion.card_id : null);
  };

  const save = () => {
    try {
      need(!duplicate || duplicated, 'This transaction is no longer available to duplicate.');
      const iso = parseDate(date);
      if (k === 'account') {
        if (accountType === 'card') createCard(name, Number(dueDay));
        else createAccount(name, money(amount), today());
      } else if (k === 'card') {
        createCard(name, Number(dueDay));
      } else if (k === 'debt') {
        createDebtPerson(name);
      } else if (k === 'jar') {
        createJar({ name, type, target: money(amount), isBudget, month });
      } else if (k === 'category') {
        saveCategoryBudget(name, amount.trim() ? money(amount) : null, month, id);
      } else {
        need(iso, 'Enter a valid date as MM-DD-YYYY.');
        if (k === 'pay-card') {
          need(acct, 'Choose the account to pay from.');
          payCard({ date: iso!, accountId: acct!, cardId: cardParam!, chargeIds: selected.map((c) => c.id) });
        } else if (k === 'debt-payment') {
          need(debtJarId, 'Choose the person this payment is for.');
          need(selectedDebtTransactions.length > 0, 'Select at least one unpaid debt transaction.');
          if (selectedDebtNet !== 0) {
            need(acct, selectedDebtNet > 0 ? 'Choose the account to pay from.' : 'Choose the account that received the payment.');
          }
          settleDebtTransactions({
            date: iso!, accountId: selectedDebtNet === 0 ? null : acct, debtJarId: debtJarId!,
            transactionIds: selectedDebtTransactions.map((transaction) => transaction.id),
          });
        } else if (k === 'income') {
          need(acct, 'Choose the account that received the money.');
          const input = {
            date: iso!, description: desc, accountId: acct!, amount: money(amount),
            allocations: allocateOn
              ? incomeJarChoices
                .map((j) => ({ jarId: j.id, amount: money(alloc[j.id] ?? '') }))
                .filter((a) => a.amount > 0)
              : [],
          };
          if (id) updateIncome(id, input);
          else addIncome(input);
        } else if (k === 'expense') {
          if (!paidByPerson) need(acct || card, 'Choose an account or a credit card.');
          need(!paidByPerson || debtJarId, 'Choose the person who paid for this expense.');
          const input = {
            date: iso!, description: desc, amount: money(amount),
            accountId: paidByPerson ? null : acct, cardId: paidByPerson || acct ? null : card,
            jarId: jar ?? UNALLOC,
            categoryId: chosenJar?.is_budget === 1 ? cat : null,
            debtJarId,
            paidByPerson,
          };
          if (id) updateExpense(id, input);
          else addExpense(input);
        } else if (k === 'transfer') {
          need(acct && toAcct, 'Choose both accounts.');
          need(jar, 'Choose the JAR the money comes from.');
          addTransfer({ date: iso!, description: desc, fromId: acct!, toId: toAcct!, jarId: jar!, amount: money(amount) });
        } else if (jarTransfer) {
          need(acct, 'Choose the account.');
          need(jar && toJar, 'Choose the JARs to move between.');
          addAllocation({ date: iso!, accountId: acct!, fromJar: jar!, toJar: toJar!, amount: money(amount) });
        }
      }
      router.back();
    } catch (e) {
      Alert.alert('Can’t save', e instanceof Error ? e.message : 'Something went wrong.');
    }
  };

  const Pick = ({ label, items, value, set }: { label: string; items: { id: string; name: string }[]; value: string | null; set: (v: string) => void }) => (
    <>
      <Txt sub style={{ fontSize: 13, marginBottom: 4 }}>{label}</Txt>
      <Chips>
        {items.map((i) => <Chip key={i.id} label={i.name} active={value === i.id} onPress={() => set(i.id)} />)}
      </Chips>
    </>
  );

  const dated = ['income', 'expense', 'transfer', 'allocate', 'pay-card', 'debt-payment'].includes(k);
  // Expense and income forms put each label on the same row as its input.
  const inlineForm = k === 'expense' || k === 'income' || k === 'transfer';
  const pickerValue = useMemo(() => {
    const iso = parseDate(date) ?? today();
    return new Date(`${iso}T00:00:00`);
  }, [date]);
  const openDatePicker = () => {
    if (Platform.OS === 'android') {
      DateTimePickerAndroid.open({
        value: pickerValue,
        mode: 'date',
        onValueChange: (_event, selectedDate) => setDate(toDisplay(isoOf(selectedDate))),
      });
    } else {
      setDateDraft(pickerValue);
      setDatePickerOpen(true);
    }
  };
  const showAmount = !['card', 'debt', 'pay-card', 'debt-payment'].includes(k)
    && !(k === 'account' && accountType === 'card');
  // Expenses lead with a large amount so it is typed first.
  const amountHero = (
    <View style={{ alignItems: 'center', marginBottom: 14 }}>
      <Txt sub style={{ fontSize: 13, marginBottom: 2 }}>Amount</Txt>
      <TextInput
        value={amount}
        onChangeText={setAmount}
        keyboardType="decimal-pad"
        placeholder="0.00"
        placeholderTextColor={palette.sub}
        accessibilityLabel="Amount"
        autoFocus={!source}
        style={{ color: palette.text, fontSize: 40, fontWeight: '600', textAlign: 'center', minWidth: 180, fontVariant: ['tabular-nums'] }}
      />
    </View>
  );
  const dateBlock = (
    dated && (
          <View style={{ marginBottom: 12, flexDirection: inlineForm ? 'row' : 'column', alignItems: inlineForm ? 'center' : undefined }}>
            <Txt sub style={{ fontSize: 13, marginBottom: inlineForm ? 0 : 4, width: inlineForm ? 110 : undefined }}>Date</Txt>
            <Pressable
              onPress={openDatePicker}
              accessibilityRole="button"
              accessibilityLabel={`Date: ${date}`}
              accessibilityHint="Opens date picker"
              style={({ pressed }) => ({
                flex: inlineForm ? 1 : undefined,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'space-between',
                backgroundColor: palette.bg,
                borderRadius: 10,
                padding: 12,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <Txt>{date}</Txt>
              <Txt sub>Change</Txt>
            </Pressable>
            {Platform.OS !== 'android' && (
              <Modal
                visible={datePickerOpen}
                transparent
                animationType="slide"
                onRequestClose={() => setDatePickerOpen(false)}
              >
                <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' }}>
                  <Pressable
                    onPress={() => setDatePickerOpen(false)}
                    accessibilityRole="button"
                    accessibilityLabel="Close date picker"
                    style={{ flex: 1 }}
                  />
                  <View style={{
                    backgroundColor: palette.surface,
                    padding: 16,
                    paddingBottom: 24,
                    borderTopLeftRadius: 20,
                    borderTopRightRadius: 20,
                  }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Pressable onPress={() => setDatePickerOpen(false)} accessibilityRole="button">
                        <Txt sub>Cancel</Txt>
                      </Pressable>
                      <Txt bold>Select date</Txt>
                      <Pressable
                        onPress={() => {
                          setDate(toDisplay(isoOf(dateDraft)));
                          setDatePickerOpen(false);
                        }}
                        accessibilityRole="button"
                        accessibilityLabel="Confirm date"
                      >
                        <Txt style={{ color: palette.accent, fontWeight: '600' }}>Done</Txt>
                      </Pressable>
                    </View>
                    <DateTimePicker
                      value={dateDraft}
                      mode="date"
                      display="spinner"
                      textColor={palette.text}
                      onValueChange={(_event, selectedDate) => setDateDraft(selectedDate)}
                    />
                  </View>
                </View>
              </Modal>
            )}
          </View>
        )
  );
  const amountBlock = showAmount && (
    <Field
      label={k === 'account' ? 'Current balance (optional)' : k === 'jar' || k === 'category' ? 'Monthly budget or target (optional)' : 'Amount'}
      value={amount}
      onChangeText={setAmount}
      keyboardType="decimal-pad"
      placeholder="0.00"
    />
  );

  const renderDebtGroup = (title: string, emptyText: string, transactions: typeof debtTransactions) => {
    const selectedInGroup = transactions.filter((transaction) => picked[transaction.id] !== false);
    const allSelected = transactions.length > 0 && selectedInGroup.length === transactions.length;
    const total = selectedInGroup.reduce((sum, transaction) => sum + transaction.amount, 0);
    return (
      <View style={{ marginTop: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
          <Pressable
            onPress={() => setPicked((previous) => ({
              ...previous,
              ...Object.fromEntries(transactions.map((transaction) => [transaction.id, !allSelected])),
            }))}
            disabled={transactions.length === 0}
            accessibilityRole="checkbox"
            accessibilityLabel={`${allSelected ? 'Unselect all' : 'Select all'}: ${title}`}
            accessibilityState={{ checked: allSelected, disabled: transactions.length === 0 }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}
          >
            <CheckboxMark checked={allSelected} color={palette.accent} onAccent={palette.onAccent} />
            <Txt bold>{title}</Txt>
          </Pressable>
          <Txt sub>{fmt(total)}</Txt>
        </View>
        <View style={{ height: 1, backgroundColor: palette.div, marginBottom: 4 }} />
        {transactions.length === 0
          ? <Txt sub style={{ fontSize: 13 }}>{emptyText}</Txt>
          : transactions.map((transaction) => {
            const checked = picked[transaction.id] !== false;
            const fullDate = toDisplay(transaction.date);
            return (
              <ChargeCheckbox
                key={transaction.id}
                date={fullDate.slice(0, 5)}
                description={transaction.description || 'Debt transaction'}
                amount={fmt(transaction.amount)}
                accessibilityLabel={`${fullDate} ${transaction.description || 'Debt transaction'} ${fmt(transaction.amount)}`}
                checked={checked}
                onPress={() => setPicked((previous) => ({ ...previous, [transaction.id]: !checked }))}
                color={palette.accent}
                onAccent={palette.onAccent}
              />
            );
          })}
      </View>
    );
  };

  const switchTransferMode = (mode: 'accounts' | 'jars') => {
    setTransferMode(mode);
    setAcct(null);
    setToAcct(null);
    setJar(null);
    setToJar(null);
  };
  // Switching income and expense keeps the amount, date, note and account, and clears the rest.
  const switchEntryType = (next: 'income' | 'expense') => {
    if (next === entryType) return;
    setEntryType(next);
    setCard(null);
    setPaidByPerson(false);
    setDebtJarId(null);
    setJar(null);
    setCat(null);
    setAlloc({});
    setAllocateOn(false);
  };
  const segmentTabs = <T extends string>(
    options: readonly (readonly [T, string])[],
    active: T,
    onSelect: (value: T) => void,
  ) => (
    <View
      accessibilityRole="tablist"
      style={{ flexDirection: 'row', backgroundColor: palette.bg, borderRadius: 12, padding: 4, marginBottom: 16 }}
    >
      {options.map(([value, label]) => {
        const selected = active === value;
        return (
          <Pressable
            key={value}
            onPress={() => onSelect(value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={({ pressed }) => ({
              flex: 1,
              paddingVertical: 9,
              borderRadius: 9,
              alignItems: 'center',
              backgroundColor: selected ? palette.surface : 'transparent',
              shadowColor: '#000',
              shadowOpacity: selected ? 0.08 : 0,
              shadowRadius: 4,
              shadowOffset: { width: 0, height: 1 },
              elevation: selected ? 2 : 0,
              opacity: pressed ? 0.7 : 1,
            })}
          >
            <Text style={{ color: selected ? palette.accent : palette.sub, fontSize: 14, fontWeight: '600' }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
  const transferTabs = segmentTabs(
    [['accounts', 'Between accounts'], ['jars', 'Between JARs']] as const,
    transferMode,
    switchTransferMode,
  );
  const entryTabs = segmentTabs(
    [['income', 'Income'], ['expense', 'Expense']] as const,
    entryType,
    switchEntryType,
  );

  return (
    <Screen>
      <Stack.Screen options={{ title: id ? `Edit ${k}` : duplicate ? `Duplicate ${k}` : k === 'account' && accountType === 'card' ? 'New credit card' : TITLES[k] ?? 'New' }} />
      <Card>
        {k === 'transfer' && !source && transferTabs}
        {(k === 'income' || k === 'expense') && !source && entryTabs}
        {(k === 'expense' || k === 'income' || k === 'transfer') && amountHero}
        {k === 'account' && (
          <View style={{ marginBottom: 12 }}>
            <Txt sub style={{ fontSize: 13, marginBottom: 6 }}>Add as</Txt>
            <View style={{ flexDirection: 'row', gap: 16 }}>
              {(['account', 'card'] as const).map((value) => {
                const checked = accountType === value;
                return (
                  <Pressable
                    key={value}
                    onPress={() => setAccountType(value)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked }}
                    style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}
                  >
                    <View
                      style={{
                        width: 20,
                        height: 20,
                        borderRadius: 10,
                        borderWidth: 1.5,
                        borderColor: checked ? palette.accent : palette.div,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      {checked && <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: palette.accent }} />}
                    </View>
                    <Txt>{value === 'account' ? 'Account' : 'Credit Card'}</Txt>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
        {['account', 'debt', 'jar', 'category', 'card'].includes(k) && (
          <Field
            label="Name"
            value={name}
            onChangeText={setName}
            placeholder={k === 'account' ? 'e.g. BDO' : k === 'card' ? 'e.g. BPI Visa' : k === 'debt' ? 'e.g. Ana' : k === 'jar' ? 'e.g. Baby Savings' : 'e.g. Electricity'}
          />
        )}
        {(k === 'card' || (k === 'account' && accountType === 'card')) && (
          <Field label="Due day of the month (1–31)" value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" placeholder="15" />
        )}
        {['income', 'expense', 'transfer'].includes(k) && (() => {
          const noteProps = {
            label: 'Note (optional)',
            value: desc,
            onChangeText: (value: string) => {
              setDesc(value);
              setSuggestionsDismissed(false);
            },
            placeholder: k === 'income' ? 'e.g. Salary' : 'e.g. Meralco bill',
          };
          return inlineForm ? <InlineField {...noteProps} /> : <Field {...noteProps} />;
        })()}
        {(k === 'income' || k === 'expense') && !suggestionsDismissed && suggestions.length > 0 && (
          <View style={{ marginTop: -4, marginBottom: 12 }}>
            <Txt sub style={{ fontSize: 12, marginBottom: 4 }}>Previous entries · tap to autofill</Txt>
            {suggestions.map((suggestion) => {
              const details = [
                suggestion.category_name,
                suggestion.jar_name,
                suggestion.account_name ?? suggestion.card_name ?? suggestion.debt_person_name,
              ].filter(Boolean).join(' · ');
              return (
                <Pressable
                  key={suggestion.id}
                  onPress={() => applySuggestion(suggestion)}
                  accessibilityRole="button"
                  accessibilityLabel={`Autofill from ${suggestion.description}, ${details || 'no category or source'}, ${fmt(suggestion.amount)}`}
                  style={({ pressed }) => ({
                    paddingVertical: 8,
                    paddingHorizontal: 10,
                    marginBottom: 4,
                    borderRadius: 8,
                    backgroundColor: palette.bg,
                    opacity: pressed ? 0.7 : 1,
                  })}
                >
                  <Text numberOfLines={1} style={{ color: palette.text, fontSize: 14, fontWeight: '500' }}>
                    {`${suggestion.description} · ${fmt(suggestion.amount)}`}
                  </Text>
                  {!!details && <Txt sub style={{ fontSize: 12 }}>{details}</Txt>}
                </Pressable>
              );
            })}
          </View>
        )}
        {dateBlock}
        {k !== 'expense' && k !== 'income' && k !== 'transfer' && amountBlock}

        {k === 'income' && <AccountDropdown inline label="Received in" items={accts} value={acct} onChange={setAcct} />}
        {k === 'expense' && (
          <>
            {chosenJar?.is_debt !== 1 && (
              <>
                <AccountDropdown
                  inline
                  label="Paid from"
                  items={sourceItems}
                  value={sourceValue}
                  onChange={setSource}
                  placeholder="Choose a source"
                />
                {paidByPerson ? (
                  <Txt sub style={{ fontSize: 12, marginBottom: 8 }}>
                    This records the expense and increases what you owe {debtPersonChoices.find((person) => person.id === debtJarId)?.name ?? 'them'}; your account balance is unchanged.
                  </Txt>
                ) : debtPersonChoices.length > 0 ? (
                  <AccountDropdown
                    inline
                    label="Owed by"
                    items={[{ id: '', name: 'None' }, ...debtPersonChoices]}
                    value={debtJarId ?? ''}
                    onChange={(value) => setDebtJarId(value || null)}
                    placeholder="None"
                  />
                ) : null}
              </>
            )}
          </>
        )}
        {k === 'expense' && (
          <AccountDropdown
            inline
            label="Expense JAR"
            items={jarChoices}
            value={jar}
            onChange={setJar}
            placeholder="Choose a JAR"
          />
        )}
        {k === 'expense' && chosenJar?.is_budget === 1 && (
          <AccountDropdown
            inline
            label="Category"
            items={[{ id: '', name: 'No category' }, ...cats.map((c) => ({ id: c.id, name: c.name }))]}
            value={cat ?? ''}
            onChange={(id) => setCat(id || null)}
            placeholder="No category"
          />
        )}
        {k === 'debt-payment' && (
          <>
            <Pick label="Person" items={activeDebtPersonChoices} value={debtJarId} set={setDebtJarId} />
            {renderDebtGroup(
              `You owe ${selectedDebtPerson?.name ?? 'them'}`,
              'No unpaid expenses that you owe this person.',
              youOweTransactions,
            )}
            {renderDebtGroup(
              selectedDebtPerson ? `${selectedDebtPerson.name} owes you` : 'They owe you',
              'No unpaid transactions that this person owes you. Pay any related credit card charges first.',
              theyOweTransactions,
            )}
            <View style={{ marginTop: 14, marginBottom: 8 }}>
              <Txt sub style={{ fontSize: 13 }}>Net settlement</Txt>
              <Txt bold>
                {selectedDebtTransactions.length === 0
                  ? 'Select transactions to calculate the balance.'
                  : selectedDebtNet > 0
                    ? `You pay ${selectedDebtPerson?.name ?? 'them'} ${fmt(selectedDebtPayment)}`
                    : selectedDebtNet < 0
                      ? `${selectedDebtPerson?.name ?? 'They'} pay you ${fmt(selectedDebtPayment)}`
                      : 'No payment due; the selected debts offset each other.'}
              </Txt>
            </View>
            {selectedDebtNet !== 0 && (
              <AccountDropdown
                label={selectedDebtNet > 0 ? 'Paid from account' : 'Received in account'}
                items={accts}
                value={acct}
                onChange={setAcct}
              />
            )}
          </>
        )}
        {k === 'transfer' && !jarTransfer && <AccountDropdown inline label="From account" items={accts} value={acct} onChange={setAcct} />}
        {k === 'transfer' && !jarTransfer && <AccountDropdown inline label="To account" items={accts} value={toAcct} onChange={setToAcct} />}
        {k === 'transfer' && !jarTransfer && acct && <AccountDropdown inline label="JAR it comes from" items={partChips} value={jar} onChange={setJar} placeholder="Choose a JAR" />}
        {jarTransfer && <AccountDropdown inline label="Account" items={accts} value={acct} onChange={setAcct} />}
        {jarTransfer && acct && <AccountDropdown inline label="From JAR" items={partChips} value={jar} onChange={setJar} placeholder="Choose a JAR" />}
        {jarTransfer && acct && <AccountDropdown inline label="To JAR" items={movableJarChoices} value={toJar} onChange={setToJar} placeholder="Choose a JAR" />}

        {k === 'income' && (
          <>
            <Pressable
              onPress={() => setAllocateOn(!allocateOn)}
              accessibilityRole="checkbox"
              accessibilityLabel="Allocate to JARs"
              accessibilityState={{ checked: allocateOn }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, marginBottom: allocateOn ? 4 : 0 }}
            >
              <CheckboxMark checked={allocateOn} color={palette.accent} onAccent={palette.onAccent} />
              <Txt>Allocate to JARs</Txt>
            </Pressable>
            {allocateOn && (
              <>
                {incomeJarChoices.map((j) => (
                  <InlineField
                    key={j.id}
                    label={j.is_debt === 1 ? `${j.name} · Debt` : j.name}
                    value={alloc[j.id] ?? ''}
                    keyboardType="decimal-pad"
                    placeholder="0.00"
                    onChangeText={(v) => setAlloc({ ...alloc, [j.id]: v })}
                  />
                ))}
                <Txt sub>{`Left in Unallocated: ${fmt(live(amount) - allocated)}`}</Txt>
              </>
            )}
          </>
        )}

        {k === 'pay-card' && (
          <>
            <AccountDropdown label="Pay from account" items={accts} value={acct} onChange={setAcct} />
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
              <Pressable
                onPress={() => setPicked((previous) => ({
                  ...previous,
                  ...Object.fromEntries(charges.map((charge) => [charge.id, !allChargesSelected])),
                }))}
                disabled={charges.length === 0}
                accessibilityRole="checkbox"
                accessibilityLabel={allChargesSelected ? 'Unselect all charges' : 'Select all charges'}
                accessibilityState={{ checked: allChargesSelected, disabled: charges.length === 0 }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}
              >
                <CheckboxMark checked={allChargesSelected} color={palette.accent} onAccent={palette.onAccent} />
                <Txt sub>Unpaid charges</Txt>
              </Pressable>
              <Txt bold>{`To pay ${fmt(selectedTotal)}`}</Txt>
            </View>
            <View style={{ height: 1, backgroundColor: palette.div, marginBottom: 4 }} />
            {charges.length === 0 && <Txt sub>No unpaid charges on this card.</Txt>}
            <View>
              {charges.map((charge) => {
                const checked = picked[charge.id] !== false;
                const fullDate = toDisplay(charge.date);
                return (
                  <ChargeCheckbox
                    key={charge.id}
                    date={fullDate.slice(0, 5)}
                    description={charge.description || charge.jar_name}
                    amount={fmt(charge.amount)}
                    accessibilityLabel={`${fullDate} ${charge.description || charge.jar_name} ${fmt(charge.amount)}`}
                    checked={checked}
                    onPress={() => setPicked({ ...picked, [charge.id]: !checked })}
                    color={palette.accent}
                    onAccent={palette.onAccent}
                  />
                );
              })}
            </View>
          </>
        )}

        {k === 'jar' && (
          <>
            <Pick label="Type" items={[{ id: 'rollover', name: 'Rollover' }, { id: 'fixed', name: 'Fixed payment' }]} value={type} set={(v) => setType(v as 'rollover' | 'fixed')} />
            <Chips>
              <Chip label={isBudget ? 'Budget JAR: on' : 'Budget JAR: off'} active={isBudget} onPress={() => setIsBudget(!isBudget)} />
            </Chips>
          </>
        )}
      </Card>
      <Btn label={duplicate ? 'Save duplicate' : k === 'debt-payment' ? 'Settle' : 'Save'} onPress={save} />
      {duplicate && <Btn label="Cancel" ghost onPress={() => router.back()} />}
    </Screen>
  );
}
