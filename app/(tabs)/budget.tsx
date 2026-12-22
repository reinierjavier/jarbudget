import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { categories, jars, monthSpend, transactions } from '../../src/db';
import type { Tx } from '../../src/db';
import { useQuery } from '../../src/store';
import { dayLabel, thisMonth } from '../../src/money';
import { Card, Chip, Chips, Empty, MonthBar, Row, Screen, Txt, TxRow, useC, usePrivacy } from '../../src/ui';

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
  const bj = js.find((j) => j.is_budget === 1);
  const cats = useQuery(() => categories(month, bj?.id ?? null), [month, bj?.id]);
  const exps = useQuery(
    () => bj ? transactions(month).filter((t) => t.kind === 'expense' && t.jar_id === bj.id) : [],
    [month, bj?.id],
  );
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
    const categories: Record<string, Tx[]> = {};
    exps.forEach((t) => {
      const name = t.category_name ?? 'No category';
      categories[name] = [...(categories[name] ?? []), t];
    });
    return Object.entries(categories)
      .map(([name, rows]) => ({ name, rows, total: rows.reduce((sum, t) => sum + t.amount, 0) }))
      .sort((a, b) => b.total - a.total);
  }, [exps]);

  // The expense list arrives newest first, so grouping by date keeps that order.
  const days = useMemo(() => {
    const days: Record<string, Tx[]> = {};
    exps.forEach((t) => {
      days[t.date] = [...(days[t.date] ?? []), t];
    });
    return Object.entries(days);
  }, [exps]);

  return (
    <Screen>
      <MonthBar value={month} onChange={setMonth} />
      {!bj && <Empty text="Set a Budget JAR in JARs to track monthly spending." />}

      <Pressable
        onPress={() => router.push(`/categories?month=${month}`)}
        accessibilityRole="button"
        accessibilityLabel="Manage categories and budgets"
        style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}
      >
        <Card style={{ padding: 10, marginBottom: 8 }}>
          <Row
            left={<Txt bold style={{ fontSize: 18 }}>Monthly Expenses</Txt>}
            right={bj ? (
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
            ) : <Txt sub style={{ fontSize: 13 }}>Manage categories</Txt>}
          />
          <View style={{ height: 1, backgroundColor: c.div, marginVertical: 6 }} />
          {cats.length === 0 ? (
            <Txt sub style={{ fontSize: 13 }}>Tap to add a category.</Txt>
          ) : cats.map((category) => {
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
          <Txt style={{ color: c.accent, fontSize: 13, fontWeight: '600', textAlign: 'right', marginTop: 6 }}>
            Manage categories ›
          </Txt>
        </Card>
      </Pressable>

      <Txt bold style={{ marginVertical: 4 }}>Expenses</Txt>
      <Chips>
        <Chip label="Date" active={view === 'date'} onPress={() => setView('date')} />
        <Chip label="Category" active={view === 'category'} onPress={() => setView('category')} />
      </Chips>
      {exps.length === 0 && <Empty text="No expenses this month." />}
      {view === 'date' && days.map(([date, rows]) => (
        <View key={date}>
          <Txt sub style={{ fontSize: 13, marginVertical: 4 }}>{dayLabel(date)}</Txt>
          <Card style={{ padding: 0, marginBottom: 6, overflow: 'hidden' }}>
            {rows.map((t) => <TxRow key={t.id} t={t} singleLine grouped />)}
          </Card>
        </View>
      ))}
      {view === 'category' &&
        groups.map((g) => (
          <View key={g.name}>
            <Row
              left={<Txt sub style={{ fontSize: 13, marginVertical: 4 }}>{g.name}</Txt>}
              right={<Txt sub style={{ fontSize: 13 }}>{formatAmount(g.total)}</Txt>}
            />
            <Card style={{ padding: 0, marginBottom: 6, overflow: 'hidden' }}>
              {g.rows.map((t) => <TxRow key={t.id} t={t} singleLine dayOnly grouped />)}
            </Card>
          </View>
        ))}
    </Screen>
  );
}
