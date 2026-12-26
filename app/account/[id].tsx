import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { accounts, portions, transactionsForAccount } from '../../src/db';
import type { Tx } from '../../src/db';
import { useQuery } from '../../src/store';
import { dayLabel } from '../../src/money';
import { Card, Empty, Money, Row, Screen, Txt, TxRow } from '../../src/ui';

export default function AccountDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const account = useQuery(() => accounts().find((item) => item.id === id), [id]);
  const jarBalances = useQuery(() => portions(id), [id]);
  const transactionList = useQuery(() => transactionsForAccount(id), [id]);

  const days: Record<string, Tx[]> = {};
  transactionList.forEach((transaction) => {
    days[transaction.date] = [...(days[transaction.date] ?? []), transaction];
  });

  return (
    <Screen>
      <Stack.Screen options={{ title: account?.name ?? 'Account details' }} />
      {!account ? (
        <Empty text="This account is no longer available." />
      ) : (
        <>
          <Card>
            <Txt sub>Balance</Txt>
            <Money value={account.balance} big />
          </Card>

          <Txt bold style={{ marginVertical: 8 }}>JAR breakdown</Txt>
          {jarBalances.length === 0 ? (
            <Empty text="No JAR balances in this account." />
          ) : (
            <Card style={{ paddingVertical: 8 }}>
              {jarBalances.map((jar) => (
                <Row
                  key={jar.jar_id}
                  left={<Txt>{jar.name}</Txt>}
                  right={<Money value={jar.amount} />}
                />
              ))}
            </Card>
          )}

          <Txt bold style={{ marginVertical: 8 }}>Transactions</Txt>
          {transactionList.length === 0 ? (
            <Empty text="No transactions for this account yet." />
          ) : (
            Object.entries(days).map(([date, rows]) => (
              <View key={date}>
                <Txt sub style={{ fontSize: 13, marginVertical: 6 }}>{dayLabel(date)}</Txt>
                {rows.map((transaction) => (
                  <TxRow key={transaction.id} t={transaction} hideDate hideExpenseAccount shortTransfer />
                ))}
              </View>
            ))
          )}
        </>
      )}
    </Screen>
  );
}
