import { useState } from 'react';
import { router } from 'expo-router';
import { View } from 'react-native';
import { jars, UNALLOC } from '../../src/db';
import { useQuery } from '../../src/store';
import { fundingStatus, thisMonth } from '../../src/money';
import { Card, Empty, MonthBar, Money, QuickAction, Row, Screen, Txt, usePrivacy } from '../../src/ui';

export default function Jars() {
  const [month, setMonth] = useState(thisMonth());
  const js = useQuery(() => jars(month), [month]);
  const { formatAmount } = usePrivacy();
  const mine = js.filter((j) => j.id !== UNALLOC);
  const unalloc = js.find((j) => j.id === UNALLOC);

  return (
    <Screen>
      <MonthBar value={month} onChange={setMonth} />
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
        <QuickAction label="JAR" icon="+" accessibilityLabel="Add JAR" onPress={() => router.push('/new/jar')} />
        <QuickAction label="Move" icon="↔" accessibilityLabel="Move money between JARs" onPress={() => router.push('/new/allocate')} />
      </View>
      {mine.length === 0 && <Empty text="No JARs yet. Create one, such as Baby Savings or Monthly Expenses." />}
      {mine.map((j) => (
        <Card key={j.id}>
          <Row
            left={<Txt bold>{j.is_budget ? `${j.name} · Budget JAR` : j.name}</Txt>}
            right={<Money value={j.balance} />}
          />
          <Txt sub style={{ fontSize: 13 }}>{j.type === 'fixed' ? 'Fixed payment' : 'Rollover'}</Txt>
          {j.target != null && (
            <Txt sub style={{ fontSize: 13, marginTop: 4 }}>
              {`${fundingStatus(j.funded, j.target)} · ${formatAmount(j.funded)} of ${formatAmount(j.target)} this month`}
            </Txt>
          )}
        </Card>
      ))}
      {unalloc && (
        <Card>
          <Row left={<Txt bold>Unallocated Funds</Txt>} right={<Money value={unalloc.balance} />} />
        </Card>
      )}
    </Screen>
  );
}
