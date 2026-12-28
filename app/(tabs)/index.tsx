import { accounts, cards, debtTotals, jars, transactions } from '../../src/db';
import { useQuery } from '../../src/store';
import { Card, Empty, Money, Row, Screen, Txt } from '../../src/ui';
import { router } from 'expo-router';
import { fmt, thisMonth } from '../../src/money';
import { Pressable } from 'react-native';

// The due date for a card this month, or the same day next month if this month's date has passed.
// Days are counted from today, and day numbers past the end of a short month fall on its last day.
const daysUntilDue = (dueDay: number) => {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const dueIn = (year: number, month: number) => {
    const lastDay = new Date(year, month + 1, 0).getDate();
    return new Date(year, month, Math.min(dueDay, lastDay));
  };
  let due = dueIn(now.getFullYear(), now.getMonth());
  if (due < now) due = dueIn(now.getFullYear(), now.getMonth() + 1);
  return Math.round((due.getTime() - now.getTime()) / 86400000);
};

const dueLabel = (days: number) => (days === 0 ? 'Due today' : days === 1 ? 'Due tomorrow' : `Due in ${days} days`);

export default function Home() {
  const accts = useQuery(() => accounts());
  const js = useQuery(() => jars(thisMonth()).filter((jar) => jar.is_debt !== 1));
  const debts = useQuery(() => debtTotals());
  const monthTxs = useQuery(() => transactions(thisMonth()));
  const cardList = useQuery(() => cards());
  const total = accts.reduce((s, a) => s + a.balance, 0);
  const moneyIn = monthTxs.filter((t) => t.kind === 'income').reduce((s, t) => s + t.amount, 0);
  const moneyOut = monthTxs.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0);
  const upcoming = cardList
    .filter((card) => card.unpaid > 0)
    .map((card) => ({ ...card, days: daysUntilDue(card.due_day) }))
    .sort((a, b) => a.days - b.days);

  return (
    <Screen>
      <Card>
        <Txt sub>Total household money</Txt>
        <Money value={total} big />
      </Card>

      <Card style={{ gap: 8 }}>
        <Txt bold>This month</Txt>
        <Row left={<Txt sub>Money in</Txt>} right={<Money value={moneyIn} tone="pos" />} />
        <Row left={<Txt sub>Money out</Txt>} right={<Money value={moneyOut} tone="neg" />} />
      </Card>

      {upcoming.length > 0 && (
        <>
          <Txt bold style={{ marginVertical: 8 }}>Upcoming card payments</Txt>
          <Card style={{ gap: 8 }}>
            {upcoming.map((card) => (
              <Pressable
                key={card.id}
                onPress={() => router.push(`/new/pay-card?card=${card.id}`)}
                accessibilityRole="button"
                accessibilityLabel={`${card.name}, ${fmt(card.unpaid)} ${dueLabel(card.days)}. Pay card.`}
              >
                <Row
                  left={
                    <>
                      <Txt>{card.name}</Txt>
                      <Txt sub style={{ fontSize: 13 }}>{dueLabel(card.days)}</Txt>
                    </>
                  }
                  right={<Money value={-card.unpaid} />}
                />
              </Pressable>
            ))}
          </Card>
        </>
      )}

      <Pressable onPress={() => router.navigate('/accounts')} accessibilityRole="button" accessibilityLabel="Open Accounts tab">
        <Txt bold style={{ marginVertical: 8 }}>Accounts</Txt>
        {accts.length === 0 ? (
          <Empty text="No accounts yet. Add your bank, e-wallet, or cash in the Accounts tab." />
        ) : (
          <Card style={{ gap: 8 }}>
            {accts.map((a) => (
              <Row key={a.id} left={<Txt>{a.name}</Txt>} right={<Money value={a.balance} />} />
            ))}
          </Card>
        )}
      </Pressable>

      <Pressable onPress={() => router.navigate('/jars')} accessibilityRole="button" accessibilityLabel="Open JARs tab">
        <Txt bold style={{ marginVertical: 8 }}>JARs</Txt>
        <Card style={{ gap: 8 }}>
          {js.map((j) => (
            <Row key={j.id} left={<Txt>{j.name}</Txt>} right={<Money value={j.balance} />} />
          ))}
        </Card>
      </Pressable>

      <Pressable
        onPress={() => router.navigate('/jars')}
        accessibilityRole="button"
        accessibilityLabel={`Debt totals. Owed to you ${fmt(debts.owed_to_you)}; you owe ${fmt(debts.you_owe)}. Open JARs tab.`}
      >
        <Card style={{ marginTop: 8 }}>
          <Txt bold style={{ marginBottom: 6 }}>Debt totals</Txt>
          <Row left={<Txt sub>Owed to you</Txt>} right={<Money value={debts.owed_to_you} tone="pos" />} />
          <Row left={<Txt sub>You owe</Txt>} right={<Money value={debts.you_owe} tone="neg" />} />
        </Card>
      </Pressable>
    </Screen>
  );
}
