import { accounts, jars, UNALLOC } from '../../src/db';
import { useQuery } from '../../src/store';
import { fmt } from '../../src/money';
import { Card, Empty, Money, QuickAction, Row, Screen, Txt } from '../../src/ui';
import { router } from 'expo-router';
import { thisMonth } from '../../src/money';
import { View } from 'react-native';

export default function Home() {
  const accts = useQuery(() => accounts());
  const js = useQuery(() => jars(thisMonth()));
  const total = accts.reduce((s, a) => s + a.balance, 0);
  const unalloc = js.find((j) => j.id === UNALLOC)?.balance ?? 0;

  return (
    <Screen>
      <Card>
        <Txt sub>Total household money</Txt>
        <Money value={total} big />
        <Txt sub style={{ marginTop: 6 }}>{`In JARs ${fmt(total - unalloc)} · Unallocated ${fmt(unalloc)}`}</Txt>
      </Card>

      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
        <QuickAction label="Income" icon="+" tone="positive" accessibilityLabel="Record income" onPress={() => router.push('/new/income')} />
        <QuickAction label="Expense" icon="−" tone="negative" accessibilityLabel="Record expense" onPress={() => router.push('/new/expense')} />
        <QuickAction label="Backup" icon="↗" tone="neutral" accessibilityLabel="Backup and restore" onPress={() => router.push('/settings')} />
      </View>

      <Txt bold style={{ marginVertical: 8 }}>Accounts</Txt>
      {accts.length === 0 ? (
        <Empty text="No accounts yet. Add your bank, e-wallet, or cash in the Accounts tab." />
      ) : (
        <Card>
          {accts.map((a) => (
            <Row key={a.id} left={<Txt>{a.name}</Txt>} right={<Money value={a.balance} />} />
          ))}
        </Card>
      )}

      <Txt bold style={{ marginVertical: 8 }}>JARs</Txt>
      <Card>
        {js.map((j) => (
          <Row key={j.id} left={<Txt>{j.name}</Txt>} right={<Money value={j.balance} />} />
        ))}
      </Card>
    </Screen>
  );
}
