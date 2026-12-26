import { useState } from 'react';
import { Stack, useLocalSearchParams, router } from 'expo-router';
import { View } from 'react-native';
import { accountPortions, debtPeople, jars, transactionsForJar, UNALLOC } from '../../src/db';
import type { Tx } from '../../src/db';
import { useQuery } from '../../src/store';
import { dayLabel, fmt, thisMonth } from '../../src/money';
import { Btn, Card, Empty, FundingProgress, MonthBar, Money, Row, Screen, Txt, TxRow } from '../../src/ui';

export default function JarDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [month, setMonth] = useState(thisMonth());
  const jar = useQuery(() => jars(month).find((item) => item.id === id), [id, month]);
  const people = useQuery(() => debtPeople(month), [month]);
  const accountBalances = useQuery(() => accountPortions(id), [id]);
  const transactionList = useQuery(() => transactionsForJar(month, id), [month, id]);
  const person = people.find((item) => item.id === id);

  const days: Record<string, Tx[]> = {};
  transactionList.forEach((transaction) => {
    days[transaction.date] = [...(days[transaction.date] ?? []), transaction];
  });

  const debtDetail = jar?.is_debt === 1
    ? jar.balance < 0
      ? 'Owes you'
      : jar.balance > 0
        ? 'You owe'
        : person?.unpaid_card_charges
          ? 'No paid balance'
          : 'Settled'
    : null;

  return (
    <Screen>
      <Stack.Screen options={{ title: jar?.name ?? 'JAR details' }} />
      <MonthBar value={month} onChange={setMonth} />
      {!jar ? (
        <Empty text="This JAR is no longer available." />
      ) : (
        <>
          <Card>
            <Row
              left={
                <View>
                  <Txt sub>Balance</Txt>
                  {debtDetail && <Txt sub style={{ fontSize: 13 }}>{debtDetail}</Txt>}
                </View>
              }
              right={<Money value={jar.is_debt === 1 ? Math.abs(jar.balance) : jar.balance} big />}
            />
            {jar.is_debt === 1 && person && person.unpaid_card_charges > 0 && (
              <Txt sub style={{ fontSize: 12, marginTop: 4 }}>
                {`${fmt(person.unpaid_card_charges)} on card, not yet paid`}
              </Txt>
            )}
            {jar.id !== UNALLOC && jar.is_debt !== 1 && jar.target != null && (
              <FundingProgress funded={jar.funded} target={jar.target} />
            )}
          </Card>

            {jar.is_debt !== 1 && (
              <>
                <Txt bold style={{ marginVertical: 8 }}>Account balances</Txt>
                {accountBalances.length === 0 ? (
                  <Empty text="No account balances in this JAR." />
                ) : (
                  <Card style={{ paddingVertical: 8 }}>
                    {accountBalances.map((account) => (
                      <Row
                        key={account.account_id}
                        left={<Txt>{account.name}</Txt>}
                        right={<Money value={account.amount} />}
                      />
                    ))}
                  </Card>
                )}
              </>
            )}

          {jar.is_debt === 1 ? (
            <>
              <Txt bold style={{ marginVertical: 8 }}>Debt transactions</Txt>
              {transactionList.length === 0 ? (
                <Empty text="No transactions this month." />
              ) : (
                Object.entries(days).map(([date, rows]) => (
                  <View key={date}>
                    <Txt sub style={{ fontSize: 13, marginVertical: 6 }}>{dayLabel(date)}</Txt>
                    {rows.map((transaction) => (
                      <TxRow key={transaction.id} t={transaction} hideDate shortTransfer jarContextId={jar.id} />
                    ))}
                  </View>
                ))
              )}
              <Btn
                label="Settle payment"
                small
                ghost
                onPress={() => router.push(`/new/debt-payment?person=${encodeURIComponent(jar.id)}`)}
              />
              <Txt sub style={{ fontSize: 13, marginTop: 0 }}>Unpaid card charges are not included in this balance.</Txt>
            </>
          ) : jar.is_budget === 1 ? (
            <Txt sub style={{ fontSize: 13, marginTop: 8 }}>Refer to the Budget tab for transactions.</Txt>
          ) : (
            <>
              <Txt bold style={{ marginVertical: 8 }}>Transactions</Txt>
              {transactionList.length === 0 ? (
                <Empty text="No transactions this month." />
              ) : (
                Object.entries(days).map(([date, rows]) => (
                  <View key={date}>
                    <Txt sub style={{ fontSize: 13, marginVertical: 6 }}>{dayLabel(date)}</Txt>
                    {rows.map((transaction) => (
                      <TxRow key={transaction.id} t={transaction} hideDate shortTransfer jarContextId={jar.id} />
                    ))}
                  </View>
                ))
              )}
            </>
          )}
        </>
      )}
    </Screen>
  );
}
