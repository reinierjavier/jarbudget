import { useState } from 'react';
import { router } from 'expo-router';
import { View } from 'react-native';
import { transactions } from '../../src/db';
import type { Tx } from '../../src/db';
import { useQuery } from '../../src/store';
import { dayLabel, thisMonth } from '../../src/money';
import { Btn, Chip, Chips, Empty, Field, MonthBar, Screen, Txt, TxRow, usePrivacy } from '../../src/ui';

const FILTERS: [string, string][] = [
  ['all', 'All'], ['income', 'Income'], ['expense', 'Expense'], ['transfer', 'Transfer'],
  ['allocation', 'JAR Transfer'], ['card_payment', 'Card payment'], ['debt', 'Debt settlements'], ['opening', 'Opening'],
];

// Search covers description, account, JAR, and category names.
const matches = (t: Tx, query: string) => {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return [t.description, t.account_name, t.to_account_name, t.jar_name, t.to_jar_name, t.category_name, t.debt_person_name]
    .some((v) => (v ?? '').toLowerCase().includes(q));
};

export default function Activity() {
  const [month, setMonth] = useState(thisMonth());
  const [type, setType] = useState('all');
  const [query, setQuery] = useState('');
  const { formatAmount } = usePrivacy();
  const list = useQuery(() => transactions(month), [month]);

  const shown = list.filter((t) => (
    type === 'all'
    || t.kind === type
    || (type === 'debt' && (t.kind === 'debt_payment_out' || t.kind === 'debt_payment_in' || t.kind === 'debt_offset'))
  ) && matches(t, query));
  const income = shown.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount, 0);
  const spent = shown.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0);

  // The list arrives newest first, so grouping by date keeps the same order.
  const days: Record<string, Tx[]> = {};
  shown.forEach((t) => {
    days[t.date] = [...(days[t.date] ?? []), t];
  });

  return (
    <Screen>
      <MonthBar value={month} onChange={setMonth} />
      <Btn small ghost label="Change history" onPress={() => router.push('/history')} />
      <Field label="Search" value={query} onChangeText={setQuery} placeholder="Description, account, JAR, category" />
      <Chips>
        {FILTERS.map(([v, l]) => <Chip key={v} label={l} active={type === v} onPress={() => setType(v)} />)}
      </Chips>
      <Txt sub style={{ fontSize: 13, marginBottom: 8 }}>
        {`Income ${formatAmount(income)} · Expenses ${formatAmount(spent)} · ${shown.length} ${shown.length === 1 ? 'item' : 'items'}`}
      </Txt>
      {shown.length === 0 && (
        <Empty text={list.length === 0 ? 'No activity this month. Record income or an expense to get started.' : 'Nothing matches these filters.'} />
      )}
      {Object.entries(days).map(([date, rows]) => (
        <View key={date}>
          <Txt sub style={{ fontSize: 13, marginVertical: 6 }}>{dayLabel(date)}</Txt>
          {rows.map((t) => <TxRow key={t.id} t={t} hideDate />)}
        </View>
      ))}
    </Screen>
  );
}
