import { useState } from 'react';
import { router } from 'expo-router';
import { categories, jars, monthSpend, transactions } from '../../src/db';
import { useQuery } from '../../src/store';
import { budgetStatus, fmt, thisMonth } from '../../src/money';
import { Btn, Card, Empty, MonthBar, Row, Screen, Txt, TxRow } from '../../src/ui';

export default function Budget() {
  const [month, setMonth] = useState(thisMonth());
  const js = useQuery(() => jars(month), [month]);
  const cats = useQuery(() => categories(month), [month]);
  const exps = useQuery(() => transactions(month).filter((t) => t.kind === 'expense'), [month]);
  const bj = js.find((j) => j.is_budget === 1);
  const spent = useQuery(() => (bj ? monthSpend(month, bj.id) : 0), [month, bj?.id]);

  return (
    <Screen>
      <MonthBar value={month} onChange={setMonth} />
      {!bj ? (
        <Empty text="Mark one JAR as the monthly budget. Go to JARs, tap + JAR, and turn on Budget JAR." />
      ) : (
        <Card>
          <Row left={<Txt bold>{bj.name}</Txt>} right={<Txt sub>{budgetStatus(spent, bj.target)}</Txt>} />
          <Txt sub style={{ marginTop: 6 }}>{`Budget ${bj.target != null ? fmt(bj.target) : 'not set'} · Spent ${fmt(spent)}`}</Txt>
          {bj.target != null && <Txt sub>{`Remaining ${fmt(bj.target - spent)}`}</Txt>}
        </Card>
      )}

      <Btn label="+ Category budget" onPress={() => router.push(`/new/category?month=${month}`)} />
      {cats.length === 0 && <Empty text="No categories yet. Add categories like Electricity or Groceries." />}
      {cats.map((k) => (
        <Card key={k.id}>
          <Txt bold>{k.name}</Txt>
          <Txt sub style={{ fontSize: 13 }}>
            {k.budget == null ? `${fmt(k.spent)} spent · No budget` : `${fmt(k.spent)} of ${fmt(k.budget)} · ${budgetStatus(k.spent, k.budget)}`}
          </Txt>
        </Card>
      ))}

      <Txt bold style={{ marginVertical: 8 }}>Expenses this month</Txt>
      {exps.length === 0 && <Empty text="No expenses this month." />}
      {exps.map((t) => <TxRow key={t.id} t={t} />)}
    </Screen>
  );
}
