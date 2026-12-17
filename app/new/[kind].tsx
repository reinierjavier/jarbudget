import { useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import {
  accounts, addAllocation, addExpense, addIncome, addTransfer, categories, createAccount, createJar, jars,
  portions, saveCategoryBudget, UNALLOC,
} from '../../src/db';
import { useQuery } from '../../src/store';
import { fmt, maskDate, parseDate, parseMoney, thisMonth, today, toDisplay } from '../../src/money';
import { Btn, Card, Chip, Chips, Field, Screen, Txt } from '../../src/ui';

const TITLES: Record<string, string> = {
  income: 'Income', expense: 'Expense', transfer: 'Transfer', allocate: 'Move money',
  account: 'New account', jar: 'New JAR', category: 'Category budget',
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

export default function NewScreen() {
  const { kind = 'expense', month = thisMonth() } = useLocalSearchParams<{ kind: string; month?: string }>();
  const k = String(kind);
  const accts = useQuery(() => accounts());
  const js = useQuery(() => jars(month), [month]);
  const cats = useQuery(() => categories(month), [month]);

  const [name, setName] = useState('');
  const [desc, setDesc] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(toDisplay(today()));
  const [acct, setAcct] = useState<string | null>(null);
  const [toAcct, setToAcct] = useState<string | null>(null);
  const [jar, setJar] = useState<string | null>(null);
  const [toJar, setToJar] = useState<string | null>(null);
  const [cat, setCat] = useState<string | null>(null);
  const [type, setType] = useState<'rollover' | 'fixed'>('rollover');
  const [isBudget, setIsBudget] = useState(false);
  const [alloc, setAlloc] = useState<Record<string, string>>({});

  // JARs held in the selected account (used by transfer and move-money forms).
  const parts = useQuery(() => (acct ? portions(acct) : []), [acct]);
  const partChips = parts.map((p) => ({ id: p.jar_id, name: `${p.name} ${fmt(p.amount)}` }));
  const jarChoices = js.map((j) => ({ id: j.id, name: j.name }));
  const chosenJar = js.find((j) => j.id === jar);
  const allocated = Object.values(alloc).reduce((s, v) => s + live(v), 0);

  const save = () => {
    try {
      const need = (ok: unknown, msg: string) => { if (!ok) throw new Error(msg); };
      const amt = money(amount);
      const iso = parseDate(date);
      if (k === 'account') {
        createAccount(name, amt, today());
      } else if (k === 'jar') {
        createJar({ name, type, target: amt, isBudget, month });
      } else if (k === 'category') {
        saveCategoryBudget(name, amount.trim() ? amt : null, month);
      } else {
        need(iso, 'Enter a valid date as MM-DD-YYYY.');
        if (k === 'income') {
          need(acct, 'Choose the account that received the money.');
          addIncome({
            date: iso!, description: desc, accountId: acct!, amount: amt,
            allocations: js.filter((j) => j.id !== UNALLOC)
              .map((j) => ({ jarId: j.id, amount: money(alloc[j.id] ?? '') }))
              .filter((a) => a.amount > 0),
          });
        } else if (k === 'expense') {
          need(acct, 'Choose the account paid from.');
          addExpense({
            date: iso!, description: desc, accountId: acct!, amount: amt,
            jarId: jar ?? UNALLOC,
            categoryId: chosenJar?.is_budget === 1 ? cat : null,
          });
        } else if (k === 'transfer') {
          need(acct && toAcct, 'Choose both accounts.');
          need(jar, 'Choose the JAR the money comes from.');
          addTransfer({ date: iso!, description: desc, fromId: acct!, toId: toAcct!, jarId: jar!, amount: amt });
        } else if (k === 'allocate') {
          need(acct, 'Choose the account.');
          need(jar && toJar, 'Choose the JARs to move between.');
          addAllocation({ date: iso!, accountId: acct!, fromJar: jar!, toJar: toJar!, amount: amt });
        }
      }
      router.back();
    } catch (e) {
      alert_(e instanceof Error ? e.message : 'Something went wrong.');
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

  const isTx = ['income', 'expense', 'transfer', 'allocate'].includes(k);

  return (
    <Screen>
      <Stack.Screen options={{ title: TITLES[k] ?? 'New' }} />
      <Card>
        {(k === 'account' || k === 'jar' || k === 'category') && (
          <Field label="Name" value={name} onChangeText={setName} placeholder={k === 'account' ? 'e.g. BDO' : k === 'jar' ? 'e.g. Baby Savings' : 'e.g. Electricity'} />
        )}
        {isTx && k !== 'allocate' && <Field label="Note (optional)" value={desc} onChangeText={setDesc} placeholder="e.g. Meralco bill" />}
        {isTx && <Field label="Date" value={date} onChangeText={(v) => setDate(maskDate(v))} keyboardType="number-pad" placeholder="MM-DD-YYYY" />}
        <Field
          label={k === 'account' ? 'Current balance (optional)' : k === 'jar' || k === 'category' ? 'Monthly budget or target (optional)' : 'Amount'}
          value={amount}
          onChangeText={setAmount}
          keyboardType="decimal-pad"
          placeholder="0.00"
        />

        {k === 'income' && <Pick label="Received in" items={accts} value={acct} set={setAcct} />}
        {k === 'expense' && <Pick label="Paid from" items={accts} value={acct} set={setAcct} />}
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
              <Field key={j.id} label={j.name} value={alloc[j.id] ?? ''} keyboardType="decimal-pad" placeholder="0.00"
                onChangeText={(v) => setAlloc({ ...alloc, [j.id]: v })} />
            ))}
            <Txt sub>{`Left in Unallocated: ${fmt(live(amount) - allocated)}`}</Txt>
          </>
        )}

        {k === 'jar' && (
          <>
            <Pick label="Type" items={[{ id: 'rollover', name: 'Rollover' }, { id: 'fixed', name: 'Fixed payment' }]} value={type}
              set={(v) => setType(v as 'rollover' | 'fixed')} />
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

// Alert wrapper kept local so the form stays dependency-light.
import { Alert } from 'react-native';
const alert_ = (msg: string) => Alert.alert('Can’t save', msg);
