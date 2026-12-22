import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { accounts, cards, portions } from '../../src/db';
import { useQuery } from '../../src/store';
import { Card, Empty, Money, QuickAction, Row, Screen, Txt, useC } from '../../src/ui';

function CreditCardIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 16, height: 11, borderRadius: 2, borderWidth: 1.5, borderColor: color }}>
        <View style={{ height: 3, marginTop: 2, backgroundColor: color }} />
      </View>
    </View>
  );
}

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
      <Card style={{ padding: 8, marginBottom: 4 }}>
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
          <View style={{ marginTop: 4, gap: 0 }}>
            {rows.map((r) => (
              <Row
                key={r.jar_id}
                left={<Txt sub>{r.name}</Txt>}
                right={<Money value={r.amount} />}
              />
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
        <QuickAction
          label="Add"
          icon="+"
          accessibilityLabel="Add account or credit card"
          onPress={() => router.push('/new/account')}
        />
        <QuickAction
          label="Manage"
          icon="⚙"
          accessibilityLabel="Manage accounts and credit cards"
          onPress={() => router.push('/manage-accounts')}
        />
        <QuickAction label="Transfer" icon="↔" accessibilityLabel="Transfer between accounts" onPress={() => router.push('/new/transfer')} />
      </View>
      <Txt bold style={{ marginVertical: 8 }}>Accounts</Txt>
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
      {cardList.length === 0 && <Empty text="No credit cards yet. Use Add to create one." />}
      {cardList.map((card) => (
        <Pressable
          key={card.id}
          disabled={card.unpaid === 0}
          onPress={() => router.push(`/new/pay-card?card=${card.id}`)}
          accessibilityRole="button"
          accessibilityLabel={`${card.name}, due day ${card.due_day}${card.unpaid > 0 ? ', tap to pay' : ''}`}
        >
          <Card style={{ padding: 8, marginBottom: 4 }}>
            <Row
              left={
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
                    {card.unpaid > 0 && <CreditCardIcon color={c.accent} />}
                  </View>
                  <Txt bold>{card.name}</Txt>
                  <Txt sub style={{ fontSize: 13 }}>{`Due ${card.due_day}`}</Txt>
                </View>
              }
              right={
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Money value={-card.unpaid} />
                </View>
              }
            />
          </Card>
        </Pressable>
      ))}
    </Screen>
  );
}
