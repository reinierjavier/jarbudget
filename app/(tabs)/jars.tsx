import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { accountPortions, debtPeople, jars, transactionsForJar, UNALLOC } from '../../src/db';
import type { Tx } from '../../src/db';
import { useQuery } from '../../src/store';
import { dayLabel, fmt, thisMonth } from '../../src/money';
import { Card, Empty, MonthBar, Money, Row, Screen, Txt, TxRow, useC } from '../../src/ui';

export default function Jars() {
  const [month, setMonth] = useState(thisMonth());
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const js = useQuery(() => jars(month), [month]);
  const people = useQuery(() => debtPeople(month), [month]);
  const c = useC();
  const personById = new Map(people.map((person) => [person.id, person]));
  const expandedIds = Object.keys(expanded).filter((id) => expanded[id] && js.some((j) => j.id === id));
  const expandedKey = expandedIds.join('|');
  const accountPortionsByJar = useQuery(
    () => Object.fromEntries(expandedIds.map((id) => [id, accountPortions(id)])),
    [expandedKey],
  );
  const transactionIds = expandedIds.filter((id) => {
    const jar = js.find((item) => item.id === id);
    return jar?.is_budget !== 1 && jar?.is_debt !== 1;
  });
  const transactionKey = transactionIds.join('|');
  const transactionsByJar = useQuery(
    () => Object.fromEntries(transactionIds.map((id) => [id, transactionsForJar(month, id)])),
    [month, transactionKey],
  );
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
        const fundingPercentage = j.target && j.target > 0
          ? Math.round((j.funded / j.target) * 100)
          : 0;
        const progress = Math.min(100, Math.max(0, fundingPercentage));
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
        const jarTransactions = transactionsByJar[j.id] ?? [];
        const transactionDays: Record<string, Tx[]> = {};
        jarTransactions.forEach((t) => {
          transactionDays[t.date] = [...(transactionDays[t.date] ?? []), t];
        });

        return (
          <View key={j.id}>
            {groupTitle && <Txt bold style={{ marginTop: 12, marginBottom: 6 }}>{groupTitle}</Txt>}
            <Card>
              <Pressable
                onPress={() => setExpanded((current) => ({ ...current, [j.id]: !current[j.id] }))}
                accessibilityRole="button"
                accessibilityLabel={`${j.name}, ${expanded[j.id] ? 'collapse' : 'expand'} details`}
                accessibilityState={{ expanded: !!expanded[j.id] }}
              >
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
                            transform: [{ rotate: expanded[j.id] ? '225deg' : '45deg' }],
                          }}
                        />
                      </View>
                      <Txt bold>{j.name}</Txt>
                      {detail && <Txt sub style={{ fontSize: 13 }}>{detail}</Txt>}
                    </View>
                  }
                  right={<Money value={j.is_debt === 1 ? Math.abs(j.balance) : j.balance} />}
                />
                {j.id !== UNALLOC && (
                  <View style={{ marginLeft: 32 }}>
                    {j.is_debt === 1 && person && person.unpaid_card_charges > 0 && (
                      <Txt sub style={{ fontSize: 12, marginTop: 2 }}>
                        {`${fmt(person.unpaid_card_charges)} on card, not yet paid`}
                      </Txt>
                    )}
                    {j.is_debt !== 1 && j.target != null && (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
                        <View
                          accessibilityRole="progressbar"
                          accessibilityLabel={`${fundingPercentage}% funded`}
                          accessibilityValue={{ min: 0, max: 100, now: progress }}
                          style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.div, overflow: 'hidden' }}
                        >
                          <View style={{ width: `${progress}%`, height: '100%', backgroundColor: c.accent }} />
                        </View>
                        <Txt sub style={{ width: 82, fontSize: 13, textAlign: 'right', fontVariant: ['tabular-nums'] }}>
                          {`${fundingPercentage}% Funded`}
                        </Txt>
                      </View>
                    )}
                  </View>
                )}
              </Pressable>
              {expanded[j.id] && (
                <View style={{ marginTop: 8 }}>
                  <View style={{ height: 1, backgroundColor: c.div, marginBottom: 8 }} />
                  {j.is_debt === 1 && (
                    <Pressable
                      onPress={() => router.push(`/debts?person=${encodeURIComponent(j.id)}`)}
                      accessibilityRole="button"
                      accessibilityLabel={`View ${j.name} debt history`}
                      style={{ paddingVertical: 6 }}
                    >
                      <Txt style={{ color: c.accent, fontWeight: '600' }}>View debt history and manage person</Txt>
                    </Pressable>
                  )}
                  <Txt sub style={{ fontSize: 13, marginBottom: 4 }}>Account balances</Txt>
                  {accountPortionsByJar[j.id]?.length
                    ? accountPortionsByJar[j.id].map((part) => (
                      <Row
                        key={part.account_id}
                        left={<Txt sub>{part.name}</Txt>}
                        right={<Money value={part.amount} />}
                      />
                    ))
                    : <Txt sub style={{ fontSize: 13 }}>No account balances in this JAR.</Txt>}
                  <View style={{ height: 1, backgroundColor: c.div, marginVertical: 8 }} />
                  {j.is_debt === 1 ? (
                    <Txt sub style={{ fontSize: 13, marginTop: 0 }}>Unpaid card charges are not included in this balance.</Txt>
                  ) : j.is_budget === 1 ? (
                    <Txt sub style={{ fontSize: 13, marginTop: 0 }}>Refer to the Budget tab for transactions.</Txt>
                  ) : (
                    <>

                      <Txt sub style={{ fontSize: 13, marginBottom: 4 }}>Transactions</Txt>
                      {jarTransactions.length
                        ? Object.entries(transactionDays).map(([date, rows]) => (
                          <View key={date}>
                            <Txt sub style={{ fontSize: 13, marginVertical: 4 }}>{dayLabel(date)}</Txt>
                            <View style={{ marginLeft: 8 }}>
                              {rows.map((t) => <TxRow key={t.id} t={t} compact aligned hideDate shortTransfer jarContextId={j.id} />)}
                            </View>
                          </View>
                        ))
                        : <Txt sub style={{ fontSize: 13 }}>No transactions this month.</Txt>}
                    </>
                  )}
                </View>
              )}
            </Card>
          </View>
        );
      })}
    </Screen>
  );
}
