import { Stack, useLocalSearchParams } from 'expo-router';
import { changeHistory, Snapshot } from '../src/history';
import { useQuery } from '../src/store';
import { fmt, toDisplay } from '../src/money';
import { Card, Empty, Screen, Txt } from '../src/ui';

const ACTION: Record<string, string> = { created: 'Created', edited: 'Edited', deleted: 'Deleted' };

// Lists changes to income and expenses. Pass ?tx=<id> to see one item.
export default function History() {
  const { tx } = useLocalSearchParams<{ tx?: string }>();
  const rows = useQuery(() => changeHistory(tx ?? null), [tx]);

  return (
    <Screen>
      <Stack.Screen options={{ title: tx ? 'Transaction history' : 'Change history' }} />
      {rows.length === 0 && <Empty text="No changes recorded yet." />}
      {rows.map((r) => {
        const before: Snapshot | null = r.before ? JSON.parse(r.before) : null;
        return (
          <Card key={r.id}>
            <Txt bold>{`${ACTION[r.action] ?? r.action} · ${r.at.slice(0, 16)}`}</Txt>
            <Txt sub style={{ fontSize: 13 }}>
              {`${r.description || 'Untitled'}${r.amount != null ? ` · ${fmt(r.amount)}` : ''}`}
            </Txt>
            {before && (
              <Txt sub style={{ fontSize: 13, marginTop: 4 }}>
                {`Before: ${before.description || 'Untitled'} · ${fmt(before.amount)} · ${toDisplay(before.date)}`}
              </Txt>
            )}
          </Card>
        );
      })}
    </Screen>
  );
}
