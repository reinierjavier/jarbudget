import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { View } from 'react-native';
import { categories, jars, monthSpend, transactions } from '../../src/db';
import type { Tx } from '../../src/db';
import { useQuery } from '../../src/store';
import { budgetStatus, thisMonth } from '../../src/money';
import { Btn, Card, Chip, Chips, Empty, MonthBar, Row, Screen, Txt, TxRow, usePrivacy } from '../../src/ui';

export default function Budget() {
  const [month, setMonth] = useState(thisMonth());
  const [view, setView] = useState<'date' | 'category'>('date');
  const { formatAmount } = usePrivacy();
  const js = useQuery(() => jars(month), [month]);
  const cats = useQuery(() => categories(month), [month]);
  const exps = useQuery(() => transactions(month).filter((t) => t.kind === 'expense'), [month]);
  const bj = js.find((j) => j.is_budget === 1);
  const spent = useQuery(() => (bj ? monthSpend(month, bj.id) : 0), [month, bj?.id]);

  // Expenses grouped by category, largest total first. Uncategorized expenses form their own group.
  const groups = useMemo(() => {
    const m: Record<string, Tx[]> = {};
    exps.forEach((t) => {
      const key = t.category_name ?? 'No category';
      m[key] = [...(m[key] ?? []), t];
    });
    return Object.entries(m)
      .map(([name, rows]) => ({ name, rows, total: rows.reduce((s, t) => s + t.amount, 0) }))
      .sort((a, b) => b.total - a.total);
  }, [exps]);

  return (
    <Screen>
      <MonthBar value={month} onChange={setMonth} />
      {!bj ? (
        <Empty text="Mark one JAR as the monthly budget. Go to JARs, tap + JAR, and turn on Budget JAR." />
      ) : (
        <Card>
          <Row left={<Txt bold>{bj.name}</Txt>} right={<Txt sub>{budgetStatus(spent, bj.target)}</Txt>} />
          <Txt sub style={{ marginTop: 6 }}>{`Budget ${bj.target != null ? formatAmount(bj.target) : 'not set'} · Spent ${formatAmount(spent)}`}</Txt>
          {bj.target != null && <Txt sub>{`Remaining ${formatAmount(bj.target - spent)}`}</Txt>}
        </Card>
      )}

      <Btn label="+ Category budget" onPress={() => router.push(`/new/category?month=${month}`)} />
      {cats.length === 0 && <Empty text="No categories yet. Add categories like Electricity or Groceries." />}
      {cats.map((k) => (
        <Card key={k.id}>
          <Txt bold>{k.name}</Txt>
          <Txt sub style={{ fontSize: 13 }}>
            {k.budget == null ? `${formatAmount(k.spent)} spent · No budget` : `${formatAmount(k.spent)} of ${formatAmount(k.budget)} · ${budgetStatus(k.spent, k.budget)}`}
          </Txt>
        </Card>
      ))}

      <Txt bold style={{ marginVertical: 8 }}>Expenses this month</Txt>
      <Chips>
        <Chip label="By date" active={view === 'date'} onPress={() => setView('date')} />
        <Chip label="By category" active={view === 'category'} onPress={() => setView('category')} />
      </Chips>
      {exps.length === 0 && <Empty text="No expenses this month." />}
      {view === 'date' && exps.map((t) => <TxRow key={t.id} t={t} />)}
      {view === 'category' &&
        groups.map((g) => (
          <View key={g.name} style={{ marginBottom: 8 }}>
            <Row left={<Txt bold>{g.name}</Txt>} right={<Txt>{formatAmount(g.total)}</Txt>} />
            {g.rows.map((t) => <TxRow key={t.id} t={t} />)}
          </View>
        ))}
    </Screen>
  );
}
