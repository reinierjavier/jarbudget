import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { View } from 'react-native';
import { categories, jars, monthSpend, transactions } from '../../src/db';
import type { Tx } from '../../src/db';
import { useQuery } from '../../src/store';
import { thisMonth } from '../../src/money';
import { Card, Chip, Chips, Empty, MonthBar, QuickAction, Row, Screen, Txt, TxRow, useC, usePrivacy } from '../../src/ui';

function UsageValue({ value, label, color, fontSize = 13 }: { value: string; label: string; color: string; fontSize?: number }) {
  return (
    <View accessible accessibilityLabel={label} style={{ width: 44, alignItems: 'flex-end' }}>
      <Txt style={{ width: '100%', color, fontSize, fontWeight: '600', fontVariant: ['tabular-nums'], textAlign: 'right' }}>
        {value}
      </Txt>
    </View>
  );
}

export default function Budget() {
  const [month, setMonth] = useState(thisMonth());
  const [view, setView] = useState<'date' | 'category'>('date');
  const { formatAmount } = usePrivacy();
  const c = useC();
  const js = useQuery(() => jars(month), [month]);
  const cats = useQuery(() => categories(month), [month]);
  const exps = useQuery(() => transactions(month).filter((t) => t.kind === 'expense'), [month]);
  const bj = js.find((j) => j.is_budget === 1);
  const spent = useQuery(() => (bj ? monthSpend(month, bj.id) : 0), [month, bj?.id]);
  const usagePercent = (amount: number, target: number | null) =>
    target == null ? null : target === 0 ? (amount === 0 ? '0%' : '∞%') : `${Math.round((amount / target) * 100)}%`;
  const usageColor = (amount: number, target: number | null) => {
    if (target == null) return c.sub;
    if (target === 0) return amount > 0 ? c.neg : c.pos;
    const ratio = amount / target;
    return ratio < 0.9 ? c.pos : ratio <= 1 ? c.accent : c.neg;
  };
  const budgetJarUsage = usagePercent(spent, bj?.target ?? null);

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
      {!bj && <Empty text="Set a Budget JAR in JARs to track monthly spending." />}

      <View style={{ flexDirection: 'row', width: '50%', marginBottom: 8 }}>
        <QuickAction label="Category" icon="+" accessibilityLabel="Add category budget" onPress={() => router.push(`/new/category?month=${month}`)} />
      </View>
      {(bj || cats.length > 0) && (
        <Card style={{ padding: 10, marginBottom: 8 }}>
          {bj && (
            <>
              <Row
                left={<Txt bold style={{ fontSize: 18 }}>Monthly Expenses</Txt>}
                right={
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <Txt sub style={{ fontSize: 14, flexShrink: 1, fontVariant: ['tabular-nums'] }}>
                      {bj.target != null
                        ? `${formatAmount(spent)} / ${formatAmount(bj.target - spent)}`
                        : formatAmount(spent)}
                    </Txt>
                    <UsageValue
                      value={budgetJarUsage ?? 'N/A'}
                      label={budgetJarUsage ? `Usage ${budgetJarUsage}` : 'No budget'}
                      color={budgetJarUsage ? usageColor(spent, bj.target) : c.sub}
                      fontSize={14}
                    />
                  </View>
                }
              />
              <View style={{ height: 1, backgroundColor: c.div, marginVertical: 6 }} />
            </>
          )}
          {cats.map((category) => {
            const usage = usagePercent(category.spent, category.budget);
            return (
              <View key={category.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
                <Txt bold style={{ flex: 1 }}>{category.name}</Txt>
                <Txt sub style={{ fontSize: 13 }}>
                  {category.budget == null
                    ? formatAmount(category.spent)
                    : `${formatAmount(category.spent)} / ${formatAmount(category.budget)}`}
                </Txt>
                <UsageValue
                  value={usage ?? 'N/A'}
                  label={usage ? `Usage ${usage}` : 'No budget'}
                  color={usage ? usageColor(category.spent, category.budget) : c.sub}
                />
              </View>
            );
          })}
        </Card>
      )}
      {cats.length === 0 && <Empty text="Add a category to track spending." />}

      <Txt bold style={{ marginVertical: 4 }}>Expenses</Txt>
      <Chips>
        <Chip label="Date" active={view === 'date'} onPress={() => setView('date')} />
        <Chip label="Category" active={view === 'category'} onPress={() => setView('category')} />
      </Chips>
      {exps.length === 0 && <Empty text="No expenses this month." />}
      {view === 'date' && exps.map((t) => <TxRow key={t.id} t={t} compact />)}
      {view === 'category' &&
        groups.map((g) => (
          <View key={g.name} style={{ marginBottom: 4 }}>
            <Row left={<Txt bold>{g.name}</Txt>} right={<Txt>{formatAmount(g.total)}</Txt>} />
            {g.rows.map((t) => <TxRow key={t.id} t={t} compact />)}
          </View>
        ))}
    </Screen>
  );
}
