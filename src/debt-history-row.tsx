import { Alert, Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { deleteTransaction } from './db';
import type { DebtHistoryEntry } from './db';
import { fmt, toDisplay } from './money';
import { KIND_LABEL, Money, Row, Txt, useC } from './ui';

export function DebtHistoryRow({ entry, readOnly = false }: { entry: DebtHistoryEntry; readOnly?: boolean }) {
  const c = useC();
  const unpaid = entry.unpaid_card_charge > 0;
  const unpaidDebt = entry.unpaid_debt_transaction === 1;
  const paidDebt = entry.paid_debt_transaction === 1;
  const paidCardCharge = entry.paid_card_charge === 1;
  const settled = paidDebt || paidCardCharge;
  const title = unpaid
    ? `${entry.description || 'Card charge'} · On card, not yet paid`
    : paidCardCharge
      ? `${entry.description || 'Card charge'} · Paid`
      : entry.description || KIND_LABEL[entry.kind] || 'Transaction';
  const subtitle = [
    toDisplay(entry.date),
    entry.account_name,
    entry.card_name,
  ].filter(Boolean).join(' · ');
  const amount = unpaid || paidCardCharge ? entry.amount : entry.balance_change;

  const openActions = () => {
    const buttons: { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }[] = [];
    if (!readOnly && !paidCardCharge && !paidDebt && (entry.kind === 'income' || entry.kind === 'expense')) {
      buttons.push({ text: 'Edit', onPress: () => router.push(`/new/${entry.kind}?id=${entry.id}`) });
    }
    if (!readOnly && !paidCardCharge && !paidDebt) {
      buttons.push({
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          try {
            deleteTransaction(entry.id);
          } catch (error) {
            Alert.alert('Could not delete transaction', error instanceof Error ? error.message : 'Something went wrong.');
          }
        },
      });
    }
    buttons.push({ text: 'Close', style: 'cancel' });
    Alert.alert(
      title,
      readOnly ? 'Restore this person before editing or deleting their transactions.'
        : paidDebt ? 'Delete the debt payment to unlock this transaction.'
          : paidCardCharge ? 'Delete the card payment to unlock this charge.' : subtitle,
      buttons,
    );
  };

  return (
    <Pressable
      onPress={openActions}
      accessibilityRole="button"
      accessibilityLabel={`${title}, ${settled ? 'settled' : unpaidDebt ? 'unpaid' : 'active'}, ${fmt(amount)}`}
      style={({ pressed }) => ({ paddingVertical: 8, opacity: pressed ? 0.65 : 1 })}
    >
      <Row
        left={(
          <View>
            <Txt style={settled ? { color: c.sub } : undefined}>{title}</Txt>
            <Txt sub style={{ fontSize: 12, ...(settled ? { color: c.sub } : {}) }}>{subtitle}</Txt>
            {unpaidDebt && <Txt style={{ color: c.neg, fontSize: 12, fontWeight: '600' }}>Unpaid</Txt>}
            {settled && (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                <Ionicons name="checkmark-circle" size={14} color={c.pos} />
                <Txt style={{ color: c.pos, fontSize: 12, fontWeight: '600' }}>Settled</Txt>
              </View>
            )}
          </View>
        )}
        right={unpaid || settled
          ? <Money value={amount} neutral />
          : <Money value={amount} sign />}
      />
      <View style={{ height: 1, backgroundColor: c.div, marginTop: 8 }} />
    </Pressable>
  );
}
