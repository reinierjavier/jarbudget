import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { accounts, cards, portions } from '../../src/db';
import { useQuery } from '../../src/store';
import { Card, Empty, Money, QuickAction, Row, Screen, Txt, useC } from '../../src/ui';

function AccountRow({
  account,
  expanded,
  onToggle,
  indicatorColor,
}: {
  account: { id: string; name: string; balance: number };
  expanded: boolean;
  onToggle: () => void;
  indicatorColor: string;
}) {
  const rows = useQuery(() => portions(account.id), [account.id]);
  const expandable = rows.length > 0;

  return (
    <Pressable
      onPress={expandable ? onToggle : undefined}
      accessibilityRole={expandable ? 'button' : undefined}
      accessibilityLabel={expandable ? `${expanded ? 'Hide' : 'Show'} JAR breakdown for ${account.name}` : undefined}
      accessibilityState={expandable ? { expanded } : undefined}
    >
      <Card>
        <Row
          left={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
                {expandable && (
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRightWidth: 2,
                      borderBottomWidth: 2,
                      borderColor: indicatorColor,
                      transform: [{ rotate: expanded ? '225deg' : '45deg' }],
                    }}
                  />
                )}
              </View>
              <Txt bold>{account.name}</Txt>
            </View>
          }
          right={<Money value={account.balance} />}
        />
        {expandable && expanded && (
          <View style={{ marginTop: 10 }}>
            {rows.map((r) => (
              <Row key={r.jar_id} left={<Txt sub>{r.name}</Txt>} right={<Money value={r.amount} />} />
            ))}
          </View>
        )}
      </Card>
    </Pressable>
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
        <AccountRow
          key={a.id}
          account={a}
          expanded={open === a.id}
          onToggle={() => setOpen(open === a.id ? null : a.id)}
          indicatorColor={c.sub}
        />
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
