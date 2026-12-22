import { accounts, debtTotals, jars } from '../../src/db';
import { useQuery } from '../../src/store';
import { Card, Empty, Money, QuickAction, Row, Screen, Txt } from '../../src/ui';
import { router } from 'expo-router';
import { fmt, thisMonth } from '../../src/money';
import { Pressable, View } from 'react-native';

export default function Home() {
  const accts = useQuery(() => accounts());
  const js = useQuery(() => jars(thisMonth()).filter((jar) => jar.is_debt !== 1));
  const debts = useQuery(() => debtTotals());
  const total = accts.reduce((s, a) => s + a.balance, 0);

  return (
    <Screen>
      <Card>
        <Txt sub>Total household money</Txt>
        <Money value={total} big />
      </Card>
      <Pressable
        onPress={() => router.push('/debts')}
        accessibilityRole="button"
        accessibilityLabel={`Debt totals. Owed to you ${fmt(debts.owed_to_you)}; you owe ${fmt(debts.you_owe)}. Open debts.`}
      >
        <Card style={{ marginTop: 8 }}>
          <Txt bold style={{ marginBottom: 6 }}>Debt totals</Txt>
          <Row left={<Txt sub>Owed to you</Txt>} right={<Money value={debts.owed_to_you} />} />
          <Row left={<Txt sub>You owe</Txt>} right={<Money value={debts.you_owe} />} />
        </Card>
      </Pressable>

      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
        <QuickAction label="Income" icon="+" tone="positive" accessibilityLabel="Record income" onPress={() => router.push('/new/income')} />
        <QuickAction label="Expense" icon="−" tone="negative" accessibilityLabel="Record expense" onPress={() => router.push('/new/expense')} />
        <QuickAction label="Backup" icon="↗" tone="neutral" accessibilityLabel="Backup and restore" onPress={() => router.push('/settings')} />
      </View>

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

      <Txt bold style={{ marginVertical: 8 }}>JARs</Txt>
      <Card style={{ gap: 8 }}>
        {js.map((j) => (
          <Row key={j.id} left={<Txt>{j.name}</Txt>} right={<Money value={j.balance} />} />
        ))}
      </Card>
    </Screen>
  );
}
