import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { debtPeople, jars, UNALLOC } from '../../src/db';
import { useQuery } from '../../src/store';
import { fmt, thisMonth } from '../../src/money';
import { Btn, Card, Empty, FundingProgress, MonthBar, Money, Row, Screen, Txt } from '../../src/ui';

export default function Jars() {
  const [month, setMonth] = useState(thisMonth());
  const js = useQuery(() => jars(month), [month]);
  const people = useQuery(() => debtPeople(month), [month]);
  const personById = new Map(people.map((person) => [person.id, person]));
  const budgetJars = js.filter((j) => j.id !== UNALLOC && j.is_budget === 1 && j.is_debt !== 1);
  const regularJars = js.filter((j) => j.id !== UNALLOC && j.is_budget !== 1 && j.is_debt !== 1);
  const debtJars = js.filter((j) => j.is_debt === 1).sort((a, b) => a.name.localeCompare(b.name));
  const unalloc = js.find((j) => j.id === UNALLOC);
  const regularGroupJars = [...regularJars, ...(unalloc ? [unalloc] : [])];
  const listedJars = [...budgetJars, ...regularGroupJars, ...debtJars];

  return (
    <Screen>
      <MonthBar value={month} onChange={setMonth} />
      {!js.some((j) => j.id !== UNALLOC) && <Empty text="No JARs yet. Create one, such as Baby Savings or Monthly Expenses." />}
      {listedJars.map((j) => {
        const person = personById.get(j.id);
        const detail = j.id === UNALLOC
          ? null
          : j.is_debt === 1
            ? j.balance < 0
              ? 'Owes you'
              : j.balance > 0
                ? 'You owe'
                : person?.unpaid_card_charges
                  ? 'No paid balance'
                  : 'Settled'
            : j.type === 'fixed' ? 'Fixed payment' : 'Rollover';
        const groupTitle = j.id === budgetJars[0]?.id
          ? 'Budget JAR'
          : j.id === regularGroupJars[0]?.id
            ? 'Regular JARs'
            : j.id === debtJars[0]?.id
              ? 'Debt JARs'
              : null;

        return (
          <View key={j.id}>
            {groupTitle && <Txt bold style={{ marginTop: 12, marginBottom: 6 }}>{groupTitle}</Txt>}
            <Card>
              <Pressable
                onPress={() => router.push(j.is_budget === 1 ? '/budget' : `/jar/${j.id}`)}
                accessibilityRole="button"
                accessibilityLabel={`View details for ${j.name}`}
              >
                <Row
                  left={
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <Txt bold>{j.name}</Txt>
                      {detail && <Txt sub style={{ fontSize: 13 }}>{detail}</Txt>}
                    </View>
                  }
                  right={<Money value={j.is_debt === 1 ? Math.abs(j.balance) : j.balance} tone={j.is_debt === 1 ? (j.balance < 0 ? 'pos' : j.balance > 0 ? 'neg' : undefined) : undefined} />}
                />
                {j.id !== UNALLOC && (
                  <View>
                    {j.is_debt === 1 && person && person.unpaid_card_charges > 0 && (
                      <Txt sub style={{ fontSize: 12, marginTop: 2 }}>
                        {`${fmt(person.unpaid_card_charges)} on card, not yet paid`}
                      </Txt>
                    )}
                    {j.is_debt !== 1 && j.target != null && (
                      <FundingProgress funded={j.funded} target={j.target} />
                    )}
                  </View>
                )}
              </Pressable>
            </Card>
          </View>
        );
      })}
      <Btn label="Add JAR" onPress={() => router.push('/new/jar')} />
    </Screen>
  );
}
