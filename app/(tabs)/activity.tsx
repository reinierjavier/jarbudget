import { useState } from 'react';
import { transactions } from '../../src/db';
import { useQuery } from '../../src/store';
import { thisMonth } from '../../src/money';
import { Empty, MonthBar, Screen, TxRow } from '../../src/ui';

export default function Activity() {
  const [month, setMonth] = useState(thisMonth());
  const list = useQuery(() => transactions(month), [month]);
  return (
    <Screen>
      <MonthBar value={month} onChange={setMonth} />
      {list.length === 0 && <Empty text="No activity this month. Record income or an expense to get started." />}
      {list.map((t) => <TxRow key={t.id} t={t} />)}
    </Screen>
  );
}
