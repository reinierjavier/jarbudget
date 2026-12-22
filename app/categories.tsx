import { useState } from 'react';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { categories } from '../src/db';
import { thisMonth } from '../src/money';
import { useQuery } from '../src/store';
import { Btn, Card, Empty, MonthBar, Row, Screen, Txt, usePrivacy } from '../src/ui';

export default function Categories() {
  const params = useLocalSearchParams<{ month?: string }>();
  const [month, setMonth] = useState(params.month ?? thisMonth());
  const items = useQuery(() => categories(month), [month]);
  const { formatAmount } = usePrivacy();

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Categories' }} />
      <MonthBar value={month} onChange={setMonth} />
      {items.length === 0 ? (
        <Empty text="No categories yet. Add one to start tracking category budgets." />
      ) : items.map((category) => (
        <Card key={category.id} style={{ padding: 12 }}>
          <Row
            left={<Txt bold>{category.name}</Txt>}
            right={
              <Btn
                label="Edit"
                small
                ghost
                onPress={() => router.push(`/new/category?month=${month}&id=${category.id}`)}
              />
            }
          />
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 4 }}>
            <Txt sub style={{ fontSize: 13 }}>Monthly budget</Txt>
            <Txt style={{ fontSize: 13 }}>
              {category.budget == null ? 'No budget set' : formatAmount(category.budget)}
            </Txt>
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: 2 }}>
            <Txt sub style={{ fontSize: 13 }}>Spent this month</Txt>
            <Txt style={{ fontSize: 13 }}>{formatAmount(category.spent)}</Txt>
          </View>
        </Card>
      ))}
      <Btn label="Add category" onPress={() => router.push(`/new/category?month=${month}`)} />
    </Screen>
  );
}
