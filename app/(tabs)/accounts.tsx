import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { accounts, cards, portions } from '../../src/db';
import { useQuery } from '../../src/store';
import { Card, Empty, Money, QuickAction, Row, Screen, Txt, useC } from '../../src/ui';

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
  const c = useC();
  return (
    <Screen>
      <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
        <QuickAction label="Account" icon="+" accessibilityLabel="Add account" onPress={() => router.push('/new/account')} />
        <QuickAction label="Transfer" icon="↔" accessibilityLabel="Transfer between accounts" onPress={() => router.push('/new/transfer')} />
      </View>
      {list.length === 0 && <Empty text="No accounts yet. Add an account and its current balance." />}
      {list.map((a) => (
        <Pressable
          key={a.id}
          onPress={() => setOpen(open === a.id ? null : a.id)}
          accessibilityRole="button"
          accessibilityLabel={`${open === a.id ? 'Hide' : 'Show'} JAR breakdown for ${a.name}`}
          accessibilityState={{ expanded: open === a.id }}
        >
          <Card>
            <Row
              left={
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
                    <View
                      style={{
                        width: 8,
                        height: 8,
                        borderRightWidth: 2,
                        borderBottomWidth: 2,
                        borderColor: c.sub,
                        transform: [{ rotate: open === a.id ? '225deg' : '45deg' }],
                      }}
                    />
                  </View>
                  <Txt bold>{a.name}</Txt>
                </View>
              }
              right={<Money value={a.balance} />}
            />
            {open === a.id && <Split id={a.id} />}
          </Card>
        </Pressable>
      ))}

      <Txt bold style={{ marginVertical: 8 }}>Credit cards</Txt>
      <View style={{ flexDirection: 'row', width: '50%', marginBottom: 8 }}>
        <QuickAction label="Credit card" icon="+" accessibilityLabel="Add credit card" onPress={() => router.push('/new/card')} />
      </View>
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
