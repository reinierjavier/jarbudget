import { useEffect, useRef, useState } from 'react';
import { Alert, PanResponder, Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePreventRemove } from 'expo-router';
import { accounts, cards, reorderAccounts, updateAccountNames, updateCardDetails } from '../src/db';
import type { Account } from '../src/db';
import { useQuery } from '../src/store';
import { Btn, Empty, Field, Screen, Txt, useC } from '../src/ui';

type EditingCard = { id: string } | null;
const ACCOUNT_ROW_HEIGHT = 53;

function DraggableAccountRow({
  account,
  position,
  count,
  name,
  dragging,
  onNameChange,
  onDragStart,
  onDragTo,
  onDragEnd,
  onDragCancel,
}: {
  account: Account;
  position: number;
  count: number;
  name: string;
  dragging: boolean;
  onNameChange: (value: string) => void;
  onDragStart: () => void;
  onDragTo: (index: number) => void;
  onDragEnd: () => void;
  onDragCancel: () => void;
}) {
  const c = useC();
  const startPosition = useRef(position);
  const propsRef = useRef({ position, count, onDragStart, onDragTo, onDragEnd, onDragCancel });
  propsRef.current = { position, count, onDragStart, onDragTo, onDragEnd, onDragCancel };
  const panResponder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onStartShouldSetPanResponderCapture: () => true,
    onPanResponderGrant: () => {
      startPosition.current = propsRef.current.position;
      propsRef.current.onDragStart();
    },
    onPanResponderMove: (_event, gesture) => {
      const { count: total, onDragTo } = propsRef.current;
      const index = Math.max(0, Math.min(total - 1, startPosition.current + Math.round(gesture.dy / ACCOUNT_ROW_HEIGHT)));
      onDragTo(index);
    },
    onPanResponderRelease: () => propsRef.current.onDragEnd(),
    onPanResponderTerminate: () => propsRef.current.onDragCancel(),
    onPanResponderTerminationRequest: () => false,
  })).current;

  return (
    <View style={{
      paddingVertical: 6,
      borderBottomWidth: 1,
      borderBottomColor: c.div,
      backgroundColor: dragging ? c.surface : 'transparent',
      opacity: dragging ? 0.85 : 1,
    }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View
          {...panResponder.panHandlers}
          accessible
          accessibilityRole="button"
          accessibilityLabel={`Reorder ${account.name}`}
          accessibilityHint="Drag up or down to change account order."
          style={{
            width: 30,
            height: 36,
            alignItems: 'center',
            justifyContent: 'center',
            opacity: dragging ? 0.65 : 1,
          }}
        >
          <Ionicons name="reorder-three-outline" size={22} color={c.sub} />
        </View>
        <TextInput
          value={name}
          onChangeText={onNameChange}
          accessibilityLabel={`Account name for ${account.name}`}
          placeholder="Account name"
          placeholderTextColor={c.sub}
          style={{
            flex: 1,
            height: 40,
            borderRadius: 10,
            paddingHorizontal: 12,
            backgroundColor: c.surface,
            color: c.text,
            fontSize: 16,
          }}
        />
      </View>
    </View>
  );
}

export default function ManageAccounts() {
  const accountList = useQuery(() => accounts());
  const cardList = useQuery(() => cards());
  const [editingCard, setEditingCard] = useState<EditingCard>(null);
  const [accountNames, setAccountNames] = useState<Record<string, string>>(
    () => Object.fromEntries(accountList.map((account) => [account.id, account.name])),
  );
  const [name, setName] = useState('');
  const [dueDay, setDueDay] = useState('');
  const [previewOrder, setPreviewOrder] = useState<string[] | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const previewOrderRef = useRef<string[] | null>(null);
  const c = useC();
  const accountById = new Map(accountList.map((account) => [account.id, account]));
  const displayedAccounts = previewOrder
    ? previewOrder.map((id) => accountById.get(id)).filter((account): account is Account => account !== undefined)
    : accountList;

  useEffect(() => {
    setAccountNames((current) => {
      const next = { ...current };
      accountList.forEach((account) => {
        if (next[account.id] === undefined) next[account.id] = account.name;
      });
      return next;
    });
  }, [accountList]);

  const editCard = (card: typeof cardList[number]) => {
    setEditingCard({ id: card.id });
    setName(card.name);
    setDueDay(String(card.due_day));
  };

  const saveAccountNames = () => {
    const changedAccounts = accountList
      .filter((account) => (accountNames[account.id] ?? account.name) !== account.name)
      .map((account) => ({ id: account.id, name: accountNames[account.id] ?? account.name }));
    try {
      updateAccountNames(changedAccounts);
      setAccountNames((current) => {
        const next = { ...current };
        changedAccounts.forEach(({ id, name }) => { next[id] = name.trim(); });
        return next;
      });
      return true;
    } catch (error) {
      Alert.alert('Could not save account names', error instanceof Error ? error.message : 'Something went wrong.');
      return false;
    }
  };

  const startAccountDrag = (accountId: string) => {
    const order = accountList.map((account) => account.id);
    previewOrderRef.current = order;
    setPreviewOrder(order);
    setDraggingId(accountId);
  };

  const dragAccountTo = (accountId: string, targetIndex: number) => {
    const order = previewOrderRef.current;
    if (!order) return;
    const currentIndex = order.indexOf(accountId);
    if (currentIndex === -1 || currentIndex === targetIndex) return;
    const next = [...order];
    next.splice(currentIndex, 1);
    next.splice(targetIndex, 0, accountId);
    previewOrderRef.current = next;
    setPreviewOrder(next);
  };

  const finishAccountDrag = () => {
    const order = previewOrderRef.current;
    previewOrderRef.current = null;
    setPreviewOrder(null);
    setDraggingId(null);
    if (!order) return;
    try {
      reorderAccounts(order);
    } catch (error) {
      Alert.alert('Could not arrange accounts', error instanceof Error ? error.message : 'Something went wrong.');
    }
  };

  const cancelAccountDrag = () => {
    previewOrderRef.current = null;
    setPreviewOrder(null);
    setDraggingId(null);
  };

  const saveCard = () => {
    if (!editingCard) return true;
    try {
      updateCardDetails(editingCard.id, name, Number(dueDay));
      setEditingCard(null);
      return true;
    } catch (error) {
      Alert.alert('Could not save credit card', error instanceof Error ? error.message : 'Something went wrong.');
      return false;
    }
  };

  const hasAccountNameChanges = accountList.some(
    (account) => (accountNames[account.id] ?? account.name) !== account.name,
  );
  const editingCardDetails = editingCard
    ? cardList.find((card) => card.id === editingCard.id)
    : undefined;
  const hasCardChanges = !!editingCard && (
    !editingCardDetails
    || name !== editingCardDetails.name
    || dueDay !== String(editingCardDetails.due_day)
  );
  const hasUnsavedChanges = hasAccountNameChanges || hasCardChanges;

  const savePendingChanges = () => {
    if (hasAccountNameChanges && !saveAccountNames()) return false;
    return !hasCardChanges || saveCard();
  };

  usePreventRemove(hasUnsavedChanges, ({ repeat }) => {
    Alert.alert('Unsaved changes', 'Save or discard your changes before leaving?', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setAccountNames(Object.fromEntries(accountList.map((account) => [account.id, account.name])));
          setEditingCard(null);
          repeat();
        },
      },
      {
        text: 'Save',
        onPress: () => {
          if (savePendingChanges()) repeat();
        },
      },
    ]);
  });

  return (
    <Screen>
      <Txt bold style={{ marginTop: 2, marginBottom: 6 }}>Accounts</Txt>
      {accountList.length === 0 ? (
        <Empty text="No accounts yet." />
      ) : (
        <>
          <Txt sub style={{ fontSize: 12, marginBottom: 4 }}>Drag the handle to reorder accounts.</Txt>
          {displayedAccounts.map((account, index) => (
            <DraggableAccountRow
              key={account.id}
              account={account}
              position={index}
              count={displayedAccounts.length}
              name={accountNames[account.id] ?? account.name}
              dragging={draggingId === account.id}
              onNameChange={(value) => setAccountNames((current) => ({ ...current, [account.id]: value }))}
              onDragStart={() => startAccountDrag(account.id)}
              onDragTo={(targetIndex) => dragAccountTo(account.id, targetIndex)}
              onDragEnd={finishAccountDrag}
              onDragCancel={cancelAccountDrag}
            />
          ))}
          {hasAccountNameChanges && <Btn label="Save changes" onPress={saveAccountNames} />}
        </>
      )}

      <Txt bold style={{ marginTop: 12, marginBottom: 6 }}>Credit cards</Txt>
      {cardList.length === 0 ? (
        <Empty text="No credit cards yet." />
      ) : cardList.map((card) => {
        const isEditing = editingCard?.id === card.id;
        return (
          <View key={card.id} style={{ paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.div }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View style={{ flex: 1 }}>
                <Txt bold>{card.name}</Txt>
                <Txt sub style={{ fontSize: 12 }}>{`Due ${card.due_day}`}</Txt>
              </View>
              {!isEditing && (
                <Pressable
                  onPress={() => editCard(card)}
                  accessibilityRole="button"
                  accessibilityLabel={`Edit ${card.name}`}
                  style={({ pressed }) => ({
                    width: 36,
                    height: 36,
                    alignItems: 'center',
                    justifyContent: 'center',
                    opacity: pressed ? 0.65 : 1,
                  })}
                >
                  <Ionicons name="pencil-outline" size={20} color={c.sub} />
                </Pressable>
              )}
            </View>
            {isEditing ? (
              <View style={{ marginTop: 8 }}>
                <Field label="Card name" value={name} onChangeText={setName} />
                <Field
                  label="Due day of the month (1–31)"
                  value={dueDay}
                  onChangeText={setDueDay}
                  keyboardType="number-pad"
                />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <View style={{ flex: 1 }}><Btn label="Save" small onPress={saveCard} /></View>
                  <View style={{ flex: 1 }}><Btn label="Cancel" small ghost onPress={() => setEditingCard(null)} /></View>
                </View>
              </View>
            ) : null}
          </View>
        );
      })}
    </Screen>
  );
}
