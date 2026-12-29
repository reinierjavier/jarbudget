import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { accounts, cards, categories, debtTotals, jars, monthSpend, transactions } from '../../src/db';
import { useQuery } from '../../src/store';
import { fmt, isoOf, shiftMonth, thisMonth } from '../../src/money';
import { Card, Empty, Money, PrivacyToggle, Row, Screen, Txt, useC, usePrivacy } from '../../src/ui';

// Segment colors for the spending bar. They are readable on both light and dark surfaces.
const SEGMENT_COLORS = ['#5E8C7A', '#D9907F', '#E1B25B', '#6E8FBF', '#A07FC0', '#8A8F98'];

// Day count from today to the card's next due date. Day numbers past a short month's end fall on its last day.
const dueDateOf = (dueDay: number) => {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const dueIn = (year: number, month: number) => {
    const lastDay = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(dueDay, lastDay));
  };
  let due = dueIn(now.getFullYear(), now.getMonth());
  if (due < now) due = dueIn(now.getFullYear(), now.getMonth() + 1);
  return due;
};

const daysUntil = (due: Date) => {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((due.getTime() - now.getTime()) / 86400000);
};

const dueLabel = (days: number) => (days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `${days} days left`);

const greeting = () => {
  const hour = new Date().getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
};

function ActionTile({ label, icon, onPress }: { label: string; icon: keyof typeof Ionicons.glyphMap; onPress: () => void }) {
  const c = useC();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        flex: 1,
        alignItems: 'center',
        gap: 6,
        paddingVertical: 12,
        borderRadius: 14,
        backgroundColor: c.surface,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Ionicons name={icon} size={22} color={c.accent} />
      <Txt style={{ fontSize: 12 }}>{label}</Txt>
    </Pressable>
  );
}

export default function Home() {
  const c = useC();
  const { formatAmount } = usePrivacy();
  const accts = useQuery(() => accounts());
  const js = useQuery(() => jars(thisMonth()).filter((jar) => jar.is_debt !== 1));
  const debts = useQuery(() => debtTotals());
  const monthTxs = useQuery(() => transactions(thisMonth()));
  const prevMonthTxs = useQuery(() => transactions(shiftMonth(thisMonth(), -1)));
  const [range, setRange] = useState<'7d' | 'month'>('month');
  const cardList = useQuery(() => cards());
  const budgetJar = js.find((jar) => jar.is_budget === 1);
  const cats = useQuery(() => categories(thisMonth(), budgetJar?.id ?? null), [budgetJar?.id]);
  const spent = useQuery(() => (budgetJar ? monthSpend(thisMonth(), budgetJar.id) : 0), [budgetJar?.id]);

  const total = accts.reduce((s, a) => s + a.balance, 0);
  // Last 7 days can cross a month boundary, so combine this month and the previous month, then filter by date.
  const weekStart = isoOf(new Date(Date.now() - 6 * 86400000));
  const rangeTxs = range === '7d'
    ? [...prevMonthTxs, ...monthTxs].filter((t) => t.date >= weekStart)
    : monthTxs;
  const rangeLabel = range === '7d' ? 'last 7 days' : 'this month';
  const moneyIn = rangeTxs.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount, 0);
  const moneyOut = rangeTxs.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0);
  const spendingRows = cats.filter((category) => category.spent > 0);
  const spendingTotal = spendingRows.reduce((s, category) => s + category.spent, 0);
  const upcoming = cardList
    .filter((card) => card.unpaid > 0)
    .map((card) => {
      const due = dueDateOf(card.due_day);
      return { ...card, due, days: daysUntil(due) };
    })
    .sort((a, b) => a.days - b.days);
  const dateLabel = new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).toUpperCase();

  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 12 }}>
        <View style={{ flex: 1 }}>
          <Txt sub style={{ fontSize: 12, letterSpacing: 0.8 }}>{dateLabel}</Txt>
          <Txt bold style={{ fontSize: 24 }}>{greeting()}</Txt>
        </View>
        <PrivacyToggle />
      </View>

      <Card style={{ padding: 18, backgroundColor: `${c.accent}14`, borderWidth: 1, borderColor: `${c.accent}33` }}>
        <Txt sub style={{ fontSize: 13 }}>Total household money</Txt>
        <Money value={total} big />
        <View style={{ height: 1, backgroundColor: c.div, marginVertical: 14 }} />
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
          {(['7d', 'month'] as const).map((option) => {
            const selected = range === option;
            return (
              <Pressable
                key={option}
                onPress={() => setRange(option)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={option === '7d' ? 'Show money in and out for the last 7 days' : 'Show money in and out for this month'}
                style={({ pressed }) => ({
                  paddingVertical: 6,
                  paddingHorizontal: 12,
                  borderRadius: 16,
                  backgroundColor: selected ? c.accent : c.bg,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text style={{ color: selected ? c.onAccent : c.sub, fontSize: 12, fontWeight: '600' }}>
                  {option === '7d' ? 'Last 7 days' : 'This month'}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flexDirection: 'row' }}>
          <View style={{ flex: 1 }}>
            <Txt sub style={{ fontSize: 12 }}>{`Money in ${rangeLabel}`}</Txt>
            <Money value={moneyIn} tone="pos" />
          </View>
          <View style={{ flex: 1 }}>
            <Txt sub style={{ fontSize: 12 }}>{`Money out ${rangeLabel}`}</Txt>
            <Money value={moneyOut} tone="neg" />
          </View>
        </View>
      </Card>

      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 12 }}>
        <ActionTile label="Income" icon="add-circle-outline" onPress={() => router.push('/new/income')} />
        <ActionTile label="Expense" icon="remove-circle-outline" onPress={() => router.push('/new/expense')} />
        <ActionTile label="Transfer" icon="swap-horizontal-outline" onPress={() => router.push('/new/transfer')} />
        <ActionTile label="Settle debt" icon="people-outline" onPress={() => router.push('/new/debt-payment')} />
      </View>

      <Txt bold style={{ marginVertical: 8 }}>Spending this month</Txt>
      <Pressable
        onPress={() => router.push('/budget')}
        accessibilityRole="button"
        accessibilityLabel="Spending this month. Open budget breakdown."
      >
        <Card>
          {!budgetJar ? (
            <Txt sub style={{ fontSize: 13 }}>Set a Budget JAR in JARs to see where your money goes.</Txt>
          ) : spendingRows.length === 0 ? (
            <Txt sub style={{ fontSize: 13 }}>No categorized spending this month.</Txt>
          ) : (
            <>
              <Row
                left={<Txt sub style={{ fontSize: 13 }}>Spent</Txt>}
                right={<Money value={spent} neutral />}
              />
              <View style={{ flexDirection: 'row', height: 10, borderRadius: 5, overflow: 'hidden', marginTop: 10, gap: 2 }}>
                {spendingRows.map((category, index) => (
                  <View
                    key={category.id}
                    style={{ flex: category.spent, backgroundColor: SEGMENT_COLORS[index % SEGMENT_COLORS.length] }}
                  />
                ))}
              </View>
              <View style={{ marginTop: 12, gap: 8 }}>
                {spendingRows.slice(0, 4).map((category, index) => (
                  <Row
                    key={category.id}
                    left={
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: SEGMENT_COLORS[index % SEGMENT_COLORS.length] }} />
                        <Txt style={{ fontSize: 14 }}>{category.name}</Txt>
                        <Txt sub style={{ fontSize: 12 }}>{`${Math.round((category.spent / spendingTotal) * 100)}%`}</Txt>
                      </View>
                    }
                    right={<Money value={category.spent} neutral />}
                  />
                ))}
              </View>
              <Txt sub style={{ fontSize: 12, marginTop: 10, textAlign: 'center' }}>Tap to view breakdown</Txt>
            </>
          )}
        </Card>
      </Pressable>

      {upcoming.length > 0 && (
        <>
          <Txt bold style={{ marginVertical: 8 }}>Upcoming payments</Txt>
          <Card style={{ gap: 12 }}>
            {upcoming.map((card) => (
              <Pressable
                key={card.id}
                onPress={() => router.push(`/new/pay-card?card=${card.id}`)}
                accessibilityRole="button"
                accessibilityLabel={`${card.name}, ${fmt(card.unpaid)}, ${dueLabel(card.days)}. Pay card.`}
              >
                <Row
                  left={
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                      <View style={{ width: 46, paddingVertical: 6, borderRadius: 10, alignItems: 'center', backgroundColor: c.bg }}>
                        <Txt sub style={{ fontSize: 10, fontWeight: '600' }}>
                          {card.due.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()}
                        </Txt>
                        <Txt bold style={{ fontSize: 17 }}>{card.due.getDate()}</Txt>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Txt>{card.name}</Txt>
                        <Txt sub style={{ fontSize: 12 }}>{dueLabel(card.days)}</Txt>
                      </View>
                    </View>
                  }
                  right={<Money value={-card.unpaid} />}
                />
              </Pressable>
            ))}
          </Card>
        </>
      )}

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 8 }}>
        <Txt bold>Accounts</Txt>
        <Pressable onPress={() => router.navigate('/accounts')} accessibilityRole="link" accessibilityLabel="View all accounts" hitSlop={8}>
          <Text style={{ color: c.accent, fontSize: 13 }}>View all ›</Text>
        </Pressable>
      </View>
      {accts.length === 0 ? (
        <Empty text="No accounts yet. Add your bank, e-wallet, or cash in the Accounts tab." />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 4 }} style={{ marginBottom: 12 }}>
          {accts.map((a) => (
            <Pressable
              key={a.id}
              onPress={() => router.push(`/account/${a.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`View details for ${a.name}`}
              style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
            >
              <Card style={{ width: 170, marginBottom: 0, padding: 14 }}>
                <Text numberOfLines={1} style={{ color: c.sub, fontSize: 13 }}>{a.name}</Text>
                <Money value={a.balance} />
              </Card>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginVertical: 8 }}>
        <Txt bold>JARs</Txt>
        <Pressable onPress={() => router.navigate('/jars')} accessibilityRole="link" accessibilityLabel="View all JARs" hitSlop={8}>
          <Text style={{ color: c.accent, fontSize: 13 }}>View all ›</Text>
        </Pressable>
      </View>
      {js.length === 0 ? (
        <Empty text="No JARs yet. Create one, such as Baby Savings or Monthly Expenses." />
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingRight: 4 }} style={{ marginBottom: 12 }}>
          {js.map((j) => (
            <Pressable
              key={j.id}
              onPress={() => router.push(`/jar/${j.id}`)}
              accessibilityRole="button"
              accessibilityLabel={`View details for ${j.name}`}
              style={({ pressed }) => ({ opacity: pressed ? 0.7 : 1 })}
            >
              <Card key={j.id} style={{ width: 170, marginBottom: 0, padding: 14 }}>
                <Text numberOfLines={1} style={{ color: c.sub, fontSize: 13 }}>{j.name}</Text>
                <Money value={j.balance} />
              </Card>
            </Pressable>
          ))}
        </ScrollView>
      )}

      <Pressable
        onPress={() => router.navigate('/debts')}
        accessibilityRole="button"
        accessibilityLabel={`Debt totals. Owed to you ${formatAmount(debts.owed_to_you)}; you owe ${formatAmount(debts.you_owe)}. Open debts.`}
      >
        <Card>
          <Txt bold style={{ marginBottom: 8 }}>Debts</Txt>
          <View style={{ flexDirection: 'row' }}>
            <View style={{ flex: 1 }}>
              <Txt sub style={{ fontSize: 12 }}>Owed to you</Txt>
              <Money value={debts.owed_to_you} tone="pos" />
            </View>
            <View style={{ flex: 1 }}>
              <Txt sub style={{ fontSize: 12 }}>You owe</Txt>
              <Money value={debts.you_owe} tone="neg" />
            </View>
          </View>
        </Card>
      </Pressable>
    </Screen>
  );
}
