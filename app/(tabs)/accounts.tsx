import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { accounts, cards } from '../../src/db';
import { useQuery } from '../../src/store';
import { Card, Empty, Money, Row, Screen, Txt, useC } from '../../src/ui';

function CreditCardIcon({ color }: { color: string }) {
  return (
    <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 16, height: 11, borderRadius: 2, borderWidth: 1.5, borderColor: color }}>
        <View style={{ height: 3, marginTop: 2, backgroundColor: color }} />
      </View>
    </View>
  );
}

export default function Accounts() {
  const list = useQuery(() => accounts());
  const cardList = useQuery(() => cards());
  const c = useC();
  return (
    <Screen>
      <Txt bold style={{ marginVertical: 8 }}>Accounts</Txt>
      {list.length === 0 && <Empty text="No accounts yet. Add one from Settings." />}
      {list.map((a) => (
        <Pressable
          key={a.id}
          onPress={() => router.push(`/account/${a.id}`)}
          accessibilityRole="button"
          accessibilityLabel={`View details for ${a.name}`}
        >
          <Card style={{ paddingVertical: 10, paddingHorizontal: 8, marginBottom: 6 }}>
            <Row
              left={
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="wallet-outline" size={18} color={c.sub} />
                  </View>
                  <Txt bold>{a.name}</Txt>
                </View>
              }
              right={<Money value={a.balance} />}
            />
          </Card>
        </Pressable>
      ))}

      <Txt bold style={{ marginVertical: 8 }}>Credit cards</Txt>
      {cardList.length === 0 && <Empty text="No credit cards yet. Add one from Settings." />}
      {cardList.map((card) => (
        <Pressable
          key={card.id}
          disabled={card.unpaid === 0}
          onPress={() => router.push(`/new/pay-card?card=${card.id}`)}
          accessibilityRole="button"
          accessibilityLabel={`${card.name}, due day ${card.due_day}${card.unpaid > 0 ? ', tap to pay' : ''}`}
        >
          <Card style={{ paddingVertical: 10, paddingHorizontal: 8, marginBottom: 6 }}>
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
