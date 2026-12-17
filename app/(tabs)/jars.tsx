import { useState } from 'react';
import { router } from 'expo-router';
import { jars, UNALLOC } from '../../src/db';
import { useQuery } from '../../src/store';
import { fmt, fundingStatus, thisMonth } from '../../src/money';
import { Btn, Card, Empty, MonthBar, Money, Row, Screen, Txt } from '../../src/ui';

export default function Jars() {
  const [month, setMonth] = useState(thisMonth());
  const js = useQuery(() => jars(month), [month]);
  const mine = js.filter((j) => j.id !== UNALLOC);
  const unalloc = js.find((j) => j.id === UNALLOC);

  return (
    <Screen>
      <MonthBar value={month} onChange={setMonth} />
      <Btn label="+ JAR" onPress={() => router.push('/new/jar')} />
      <Btn label="Move money between JARs" ghost onPress={() => router.push('/new/allocate')} />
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
              {`${fundingStatus(j.funded, j.target)} · ${fmt(j.funded)} of ${fmt(j.target)} this month`}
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
