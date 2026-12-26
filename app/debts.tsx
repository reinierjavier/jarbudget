import { useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  archiveJar, debtHistory, debtPeople, debtTotals, deleteTransaction, renameDebtPerson, restoreJar,
} from '../src/db';
import type { DebtHistoryEntry, DebtPerson } from '../src/db';
import { fmt, thisMonth, toDisplay } from '../src/money';
import { useQuery } from '../src/store';
import { Btn, Card, Empty, Field, KIND_LABEL, Money, MonthBar, Row, Screen, Txt, useC } from '../src/ui';

function DebtHistoryRow({ entry, readOnly = false }: { entry: DebtHistoryEntry; readOnly?: boolean }) {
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

function positionLabel(person: DebtPerson) {
  if (person.balance < 0) return `${person.name} owes you`;
  if (person.balance > 0) return `You owe ${person.name}`;
  if (person.unpaid_card_charges > 0) return 'No paid balance';
  if (person.unpaid_debt_transactions > 0) return 'Unpaid transactions';
  return 'Settled';
}

export default function Debts() {
  const { person: personParam } = useLocalSearchParams<{ person?: string }>();
  const [month, setMonth] = useState(thisMonth());
  const people = useQuery(() => debtPeople(month, true), [month]);
  const requestedPerson = people.find((person) => person.id === personParam);
  const [selectedId, setSelectedId] = useState<string | null>(requestedPerson?.id ?? null);
  const [nameDraft, setNameDraft] = useState(requestedPerson?.name ?? '');
  const totals = useQuery(() => debtTotals());
  const history = useQuery(() => selectedId ? debtHistory(selectedId) : [], [selectedId]);
  const c = useC();
  const activePeople = people.filter((person) => person.is_archived !== 1);
  const archivedPeople = people.filter((person) => person.is_archived === 1);

  useEffect(() => {
    setSelectedId(requestedPerson?.id ?? null);
    setNameDraft(requestedPerson?.name ?? '');
  }, [personParam]);

  const selectPerson = (person: DebtPerson) => {
    setSelectedId((current) => current === person.id ? null : person.id);
    setNameDraft(person.name);
  };

  const saveName = (person: DebtPerson) => {
    try {
      renameDebtPerson(person.id, nameDraft);
      setNameDraft(nameDraft.trim());
    } catch (error) {
      Alert.alert('Could not rename person', error instanceof Error ? error.message : 'Something went wrong.');
    }
  };

  const archive = (person: DebtPerson) => {
    Alert.alert('Archive person?', `${person.name} will be hidden from ${month} onward. Their history will be kept.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Archive',
        style: 'destructive',
        onPress: () => {
          try {
            archiveJar(person.id, month);
          } catch (error) {
            Alert.alert('Could not archive person', error instanceof Error ? error.message : 'Something went wrong.');
          }
        },
      },
    ]);
  };

  const restore = (person: DebtPerson) => {
    try {
      restoreJar(person.id, month);
    } catch (error) {
      Alert.alert('Could not restore person', error instanceof Error ? error.message : 'Something went wrong.');
    }
  };

  const renderPerson = (person: DebtPerson, archived = false) => {
    const settled = person.balance === 0 && person.unpaid_card_charges === 0 && person.unpaid_debt_transactions === 0;
    return (
      <Card key={person.id} style={{ marginBottom: 8 }}>
        <Pressable
          onPress={() => selectPerson(person)}
          accessibilityRole="button"
          accessibilityLabel={`${person.name}, ${positionLabel(person)}${person.balance !== 0 ? ` ${fmt(Math.abs(person.balance))}` : ''}`}
          accessibilityState={{ expanded: selectedId === person.id }}
        >
          <Row
            left={(
              <View style={{ flex: 1 }}>
                <Txt bold>{person.name}</Txt>
                <Txt sub style={{ fontSize: 13 }}>{positionLabel(person)}</Txt>
                {person.unpaid_card_charges > 0 && (
                  <Txt sub style={{ fontSize: 12, marginTop: 2 }}>
                    {`${fmt(person.unpaid_card_charges)} on card, not yet paid`}
                  </Txt>
                )}
              </View>
            )}
            right={person.balance !== 0
              ? <Money value={Math.abs(person.balance)} />
              : <Ionicons name={selectedId === person.id ? 'chevron-up' : 'chevron-down'} size={18} color={c.sub} />}
          />
        </Pressable>
        {selectedId === person.id && (
          <View style={{ marginTop: 10 }}>
            <View style={{ height: 1, backgroundColor: c.div, marginBottom: 10 }} />
            <Field label="Person name" value={nameDraft} onChangeText={setNameDraft} />
            <View style={{ flexDirection: 'row', gap: 8, marginBottom: 8 }}>
              <View style={{ flex: 1 }}><Btn label="Save name" small onPress={() => saveName(person)} /></View>
              {archived ? (
                <View style={{ flex: 1 }}><Btn label="Restore" small onPress={() => restore(person)} /></View>
              ) : settled ? (
                <View style={{ flex: 1 }}>
                  <Btn label="Archive" small ghost onPress={() => archive(person)} />
                </View>
              ) : <Txt sub style={{ flex: 1, fontSize: 12, textAlign: 'center' }}>Settle to archive</Txt>}
            </View>
            {!archived && (person.balance !== 0 || person.unpaid_debt_transactions > 0) && (
              <Btn
                label="Settle payment"
                small
                ghost
                onPress={() => router.push(`/new/debt-payment?person=${encodeURIComponent(person.id)}`)}
              />
            )}
            {!archived && !settled && (
              <Txt sub style={{ fontSize: 12, marginBottom: 8 }}>
                A person can be archived after their balance is settled and unpaid card charges are resolved.
              </Txt>
            )}
            {!archived && (
              <Txt sub style={{ fontSize: 12, marginTop: 6, marginBottom: 8 }}>
                To record an expense, use Add Expense and select this person under Debt person.
              </Txt>
            )}
            <Txt bold style={{ marginBottom: 4 }}>History</Txt>
            {history.length > 0
              ? history.map((entry) => <DebtHistoryRow key={entry.id} entry={entry} readOnly={archived} />)
              : <Txt sub style={{ fontSize: 13 }}>No transactions for this person yet.</Txt>}
          </View>
        )}
      </Card>
    );
  };

  return (
    <Screen>
      <MonthBar value={month} onChange={setMonth} />
      <Card style={{ marginBottom: 12 }}>
        <Txt bold style={{ marginBottom: 6 }}>Debt totals</Txt>
        <Row left={<Txt sub>Owed to you</Txt>} right={<Money value={totals.owed_to_you} />} />
        <Row left={<Txt sub>You owe</Txt>} right={<Money value={totals.you_owe} />} />
      </Card>
      <Txt sub style={{ fontSize: 12, marginBottom: 8 }}>Balances are lifetime totals. The month selector controls when archive or restore takes effect.</Txt>
      <Btn label="Add person" onPress={() => router.push('/new/debt')} />

      <Txt bold style={{ marginVertical: 8 }}>People</Txt>
      {activePeople.length === 0
        ? <Empty text="No people yet. Add a person to track money owed." />
        : activePeople.map((person) => renderPerson(person))}

      {archivedPeople.length > 0 && (
        <>
          <Txt bold style={{ marginVertical: 8 }}>Archived</Txt>
          {archivedPeople.map((person) => renderPerson(person, true))}
        </>
      )}
    </Screen>
  );
}
