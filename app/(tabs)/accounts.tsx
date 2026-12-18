import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { accounts, cards, portions } from '../../src/db';
import { useQuery } from '../../src/store';
import { Btn, Card, Empty, Money, Row, Screen, Txt } from '../../src/ui';

function Split({ id }: { id: string }) {
  const rows = useQuery(() => portions(id), [id]);
  return (
    <View style={{ marginTop: 10 }}>
      {rows.map((r) => (
        <Row key={r.jar_id} left={<Txt sub>{r.name}</Txt>} right={<Money value={r.amount} />} />
      ))}
    </View>
  );
}

export default function Accounts() {
  const list = useQuery(() => accounts());
  const cardList = useQuery(() => cards());
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Screen>
      <Btn label="+ Account" onPress={() => router.push('/new/account')} />
      <Btn label="Transfer between accounts" ghost onPress={() => router.push('/new/transfer')} />
      {list.length === 0 && <Empty text="No accounts yet. Add an account and its current balance." />}
      {list.map((a) => (
        <Pressable key={a.id} onPress={() => setOpen(open === a.id ? null : a.id)} accessibilityRole="button">
          <Card>
            <Row left={<Txt bold>{a.name}</Txt>} right={<Money value={a.balance} />} />
            {open === a.id && <Split id={a.id} />}
          </Card>
        </Pressable>
      ))}

      <Txt bold style={{ marginVertical: 8 }}>Credit cards</Txt>
      <Btn label="+ Credit card" ghost onPress={() => router.push('/new/card')} />
      {cardList.length === 0 && <Empty text="No credit cards yet. Add a card to record purchases on it." />}
      {cardList.map((c) => (
        <Pressable
          key={c.id}
          disabled={c.unpaid === 0}
          onPress={() => router.push(`/new/pay-card?card=${c.id}`)}
          accessibilityRole="button"
        >
          <Card>
            <Row
              left={
                <>
                  <Txt bold>{c.name}</Txt>
                  <Txt sub style={{ fontSize: 13 }}>{`Due day ${c.due_day}`}</Txt>
                </>
              }
              right={<Money value={-c.unpaid} />}
            />
            {c.unpaid > 0 && <Txt sub style={{ fontSize: 13, marginTop: 4 }}>Tap to pay</Txt>}
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
