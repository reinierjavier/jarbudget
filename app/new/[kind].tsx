import { useMemo, useState } from 'react';
import { Alert } from 'react-native';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  accounts, addAllocation, addExpense, addIncome, addTransfer, cards, categories, createAccount, createCard,
  createJar, getTransaction, jars, payCard, portions, saveCategoryBudget, unpaidCharges, updateExpense, updateIncome, UNALLOC,
} from '../../src/db';
import { useQuery } from '../../src/store';
import { fmt, maskDate, parseDate, parseMoney, thisMonth, today, toDisplay } from '../../src/money';
import { Btn, Card, Chip, Chips, Field, Screen, Txt } from '../../src/ui';

const TITLES: Record<string, string> = {
  income: 'Income', expense: 'Expense', transfer: 'Transfer', allocate: 'Move money',
  account: 'New account', jar: 'New JAR', category: 'Category budget', card: 'New credit card', 'pay-card': 'Pay card',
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

export default function NewScreen() {
  const { kind = 'expense', month = thisMonth(), id, card: cardParam } =
    useLocalSearchParams<{ kind: string; month?: string; id?: string; card?: string }>();
  const k = String(kind);
  const editing = useMemo(() => (id ? getTransaction(id) : null), [id]);

  const accts = useQuery(() => accounts());
  const cardList = useQuery(() => cards());
  const js = useQuery(() => jars(month), [month]);
  const cats = useQuery(() => categories(month), [month]);
  const charges = useQuery(() => (cardParam ? unpaidCharges(cardParam) : []), [cardParam]);

  const [name, setName] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [desc, setDesc] = useState(editing?.description ?? '');
  const [amount, setAmount] = useState(editing ? toInput(editing.amount) : '');
  const [date, setDate] = useState(toDisplay(editing?.date ?? today()));
  const [acct, setAcct] = useState<string | null>(editing?.account_id ?? null);
  const [card, setCard] = useState<string | null>(editing?.card_id ?? null);
  const [toAcct, setToAcct] = useState<string | null>(null);
  const [jar, setJar] = useState<string | null>(editing?.jar_id ?? null);
  const [toJar, setToJar] = useState<string | null>(null);
  const [cat, setCat] = useState<string | null>(editing?.category_id ?? null);
  const [type, setType] = useState<'rollover' | 'fixed'>('rollover');
  const [isBudget, setIsBudget] = useState(false);
  const [alloc, setAlloc] = useState<Record<string, string>>(
    Object.fromEntries((editing?.allocations ?? []).map((a) => [a.jar_id, toInput(a.amount)])),
  );
  const [picked, setPicked] = useState<Record<string, boolean>>({});

  // JARs held in the selected account (used by transfer and move-money forms).
  const parts = useQuery(() => (acct ? portions(acct) : []), [acct]);
  const partChips = parts.map((p) => ({ id: p.jar_id, name: `${p.name} ${fmt(p.amount)}` }));
  const jarChoices = js.map((j) => ({ id: j.id, name: j.name }));
  const chosenJar = js.find((j) => j.id === jar);
  const allocated = Object.values(alloc).reduce((s, v) => s + live(v), 0);
  const selected = charges.filter((c) => picked[c.id] !== false);
  const selectedTotal = selected.reduce((s, c) => s + c.amount, 0);

  // An expense is paid from either an account or a credit card, never both.
  const sourceItems = [
    ...accts.map((a) => ({ id: `a:${a.id}`, name: a.name })),
    ...cardList.map((c) => ({ id: `c:${c.id}`, name: `${c.name} (card)` })),
  ];
  const sourceValue = acct ? `a:${acct}` : card ? `c:${card}` : null;
  const setSource = (v: string) => {
    if (v.startsWith('c:')) {
      setCard(v.slice(2));
      setAcct(null);
    } else {
      setAcct(v.slice(2));
      setCard(null);
    }
  };

  const save = () => {
    try {
      const iso = parseDate(date);
      if (k === 'account') {
        createAccount(name, money(amount), today());
      } else if (k === 'card') {
        createCard(name, Number(dueDay));
      } else if (k === 'jar') {
        createJar({ name, type, target: money(amount), isBudget, month });
      } else if (k === 'category') {
        saveCategoryBudget(name, amount.trim() ? money(amount) : null, month);
      } else {
        need(iso, 'Enter a valid date as MM-DD-YYYY.');
        if (k === 'pay-card') {
          need(acct, 'Choose the account to pay from.');
          payCard({ date: iso!, accountId: acct!, cardId: cardParam!, chargeIds: selected.map((c) => c.id) });
        } else if (k === 'income') {
          need(acct, 'Choose the account that received the money.');
          const input = {
            date: iso!, description: desc, accountId: acct!, amount: money(amount),
            allocations: js.filter((j) => j.id !== UNALLOC)
              .map((j) => ({ jarId: j.id, amount: money(alloc[j.id] ?? '') }))
              .filter((a) => a.amount > 0),
          };
          if (id) updateIncome(id, input);
          else addIncome(input);
        } else if (k === 'expense') {
          need(acct || card, 'Choose an account or a credit card.');
          const input = {
            date: iso!, description: desc, amount: money(amount),
            accountId: acct, cardId: acct ? null : card,
            jarId: jar ?? UNALLOC,
            categoryId: chosenJar?.is_budget === 1 ? cat : null,
          };
          if (id) updateExpense(id, input);
          else addExpense(input);
        } else if (k === 'transfer') {
          need(acct && toAcct, 'Choose both accounts.');
          need(jar, 'Choose the JAR the money comes from.');
          addTransfer({ date: iso!, description: desc, fromId: acct!, toId: toAcct!, jarId: jar!, amount: money(amount) });
        } else if (k === 'allocate') {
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

  const dated = ['income', 'expense', 'transfer', 'allocate', 'pay-card'].includes(k);
  const showAmount = !['card', 'pay-card'].includes(k);

  return (
    <Screen>
      <Stack.Screen options={{ title: id ? `Edit ${k}` : TITLES[k] ?? 'New' }} />
      <Card>
        {['account', 'jar', 'category', 'card'].includes(k) && (
          <Field
            label="Name"
            value={name}
            onChangeText={setName}
            placeholder={k === 'account' ? 'e.g. BDO' : k === 'card' ? 'e.g. BPI Visa' : k === 'jar' ? 'e.g. Baby Savings' : 'e.g. Electricity'}
          />
        )}
        {k === 'card' && (
          <Field label="Due day of the month (1–31)" value={dueDay} onChangeText={setDueDay} keyboardType="number-pad" placeholder="15" />
        )}
        {['income', 'expense', 'transfer'].includes(k) && <Field label="Note (optional)" value={desc} onChangeText={setDesc} placeholder="e.g. Meralco bill" />}
        {dated && <Field label="Date" value={date} onChangeText={(v) => setDate(maskDate(v))} keyboardType="number-pad" placeholder="MM-DD-YYYY" />}
        {showAmount && (
          <Field
            label={k === 'account' ? 'Current balance (optional)' : k === 'jar' || k === 'category' ? 'Monthly budget or target (optional)' : 'Amount'}
            value={amount}
            onChangeText={setAmount}
            keyboardType="decimal-pad"
            placeholder="0.00"
          />
        )}

        {k === 'income' && <Pick label="Received in" items={accts} value={acct} set={setAcct} />}
        {k === 'expense' && <Pick label="Paid from" items={sourceItems} value={sourceValue} set={setSource} />}
        {k === 'expense' && <Pick label="JAR (none goes to Unallocated)" items={jarChoices} value={jar} set={setJar} />}
        {k === 'expense' && chosenJar?.is_budget === 1 && (
          <Pick label="Category" items={cats.map((c) => ({ id: c.id, name: c.name }))} value={cat} set={setCat} />
        )}
        {k === 'transfer' && <Pick label="From account" items={accts} value={acct} set={setAcct} />}
        {k === 'transfer' && <Pick label="To account" items={accts} value={toAcct} set={setToAcct} />}
        {k === 'transfer' && acct && <Pick label="JAR it comes from" items={partChips} value={jar} set={setJar} />}
        {k === 'allocate' && <Pick label="Account" items={accts} value={acct} set={setAcct} />}
        {k === 'allocate' && acct && <Pick label="From JAR" items={partChips} value={jar} set={setJar} />}
        {k === 'allocate' && acct && <Pick label="To JAR" items={jarChoices} value={toJar} set={setToJar} />}

        {k === 'income' && (
          <>
            <Txt sub style={{ fontSize: 13, marginBottom: 6 }}>Allocate to JARs (optional)</Txt>
            {js.filter((j) => j.id !== UNALLOC).map((j) => (
              <Field
                key={j.id}
                label={j.name}
                value={alloc[j.id] ?? ''}
                keyboardType="decimal-pad"
                placeholder="0.00"
                onChangeText={(v) => setAlloc({ ...alloc, [j.id]: v })}
              />
            ))}
            <Txt sub>{`Left in Unallocated: ${fmt(live(amount) - allocated)}`}</Txt>
          </>
        )}

        {k === 'pay-card' && (
          <>
            <Pick label="Pay from account" items={accts} value={acct} set={setAcct} />
            <Txt sub style={{ fontSize: 13, marginBottom: 6 }}>Unpaid charges (all selected by default)</Txt>
            {charges.length === 0 && <Txt sub>No unpaid charges on this card.</Txt>}
            <Chips>
              {charges.map((c) => (
                <Chip
                  key={c.id}
                  label={`${toDisplay(c.date)} ${c.description || c.jar_name} ${fmt(c.amount)}`}
                  active={picked[c.id] !== false}
                  onPress={() => setPicked({ ...picked, [c.id]: picked[c.id] === false })}
                />
              ))}
            </Chips>
            <Txt sub>{`Paying ${fmt(selectedTotal)}`}</Txt>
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
      <Btn label="Save" onPress={save} />
    </Screen>
  );
}
