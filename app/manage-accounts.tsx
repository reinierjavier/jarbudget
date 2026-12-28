import { useEffect, useRef, useState } from 'react';
import { Alert, PanResponder, Pressable, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, usePreventRemove } from 'expo-router';
import { accounts, cards, reorderAccounts, reorderCards, setAccountColor, setCardColor, updateAccountNames, updateCardDetails } from '../src/db';
import type { Account, Card } from '../src/db';
import type { AccountColor } from '../src/account-colors';
import { ColorPicker } from '../src/color-picker';
import { useQuery } from '../src/store';
import { Btn, Empty, Screen, Txt, useC } from '../src/ui';

// Each row: a 40px field plus padding and the divider. Drag math uses this height.
const ROW_HEIGHT = 8 + 40 + 8 + 1;

function DraggableAccountRow({
  account,
  position,
  count,
  name,
  dragging,
  onNameChange,
  onColorChange,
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
  onColorChange: (color: AccountColor) => void;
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
      const index = Math.max(0, Math.min(total - 1, startPosition.current + Math.round(gesture.dy / ROW_HEIGHT)));
      onDragTo(index);
    },
    onPanResponderRelease: () => propsRef.current.onDragEnd(),
    onPanResponderTerminate: () => propsRef.current.onDragCancel(),
    onPanResponderTerminationRequest: () => false,
  })).current;

  return (
    <View style={{
      paddingVertical: 8,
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
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', height: 40, borderRadius: 10, backgroundColor: c.surface }}>
          <TextInput
            value={name}
            onChangeText={onNameChange}
            accessibilityLabel={`Account name for ${account.name}`}
            placeholder="Account name"
            placeholderTextColor={c.sub}
            style={{ flex: 1, height: 40, paddingHorizontal: 8, color: c.text, fontSize: 16 }}
          />
          <ColorPicker value={account.color} onChange={onColorChange} label={account.name} />
        </View>
      </View>
    </View>
  );
}

function DraggableCardRow({
  card,
  position,
  count,
  name,
  dueDay,
  dragging,
  onDetailsChange,
  onColorChange,
  onDragStart,
  onDragTo,
  onDragEnd,
  onDragCancel,
}: {
  card: Card;
  position: number;
  count: number;
  name: string;
  dueDay: string;
  dragging: boolean;
  onDetailsChange: (details: { name: string; dueDay: string }) => void;
  onColorChange: (color: AccountColor) => void;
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
      const index = Math.max(0, Math.min(total - 1, startPosition.current + Math.round(gesture.dy / ROW_HEIGHT)));
      onDragTo(index);
    },
    onPanResponderRelease: () => propsRef.current.onDragEnd(),
    onPanResponderTerminate: () => propsRef.current.onDragCancel(),
    onPanResponderTerminationRequest: () => false,
  })).current;

  return (
    <View style={{
      paddingVertical: 8,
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
          accessibilityLabel={`Reorder ${card.name}`}
          accessibilityHint="Drag up or down to change credit card order."
          style={{ width: 30, height: 36, alignItems: 'center', justifyContent: 'center', opacity: dragging ? 0.65 : 1 }}
        >
          <Ionicons name="reorder-three-outline" size={22} color={c.sub} />
        </View>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'center', height: 40, borderRadius: 10, backgroundColor: c.surface }}>
          <TextInput
            value={name}
            onChangeText={(value) => onDetailsChange({ name: value, dueDay })}
            accessibilityLabel={`Credit card name for ${card.name}`}
            placeholder="Card name"
            placeholderTextColor={c.sub}
            style={{ flex: 1, height: 40, paddingHorizontal: 8, color: c.text, fontSize: 16 }}
          />
          <ColorPicker value={card.color} onChange={onColorChange} label={card.name} />
        </View>
        <Txt sub style={{ fontSize: 12 }}>Due</Txt>
        <TextInput
          value={dueDay}
          onChangeText={(value) => onDetailsChange({ name, dueDay: value })}
          accessibilityLabel={`Due day for ${card.name}, from 1 to 31`}
          keyboardType="number-pad"
          placeholder="1–31"
          placeholderTextColor={c.sub}
          style={{
            width: 58,
            height: 40,
            borderRadius: 10,
            paddingHorizontal: 8,
            backgroundColor: c.surface,
            color: c.text,
            fontSize: 16,
            textAlign: 'center',
          }}
        />
      </View>
    </View>
  );
}

export default function ManageAccounts() {
  const accountList = useQuery(() => accounts());
  const cardList = useQuery(() => cards());
  const [accountNames, setAccountNames] = useState<Record<string, string>>(
    () => Object.fromEntries(accountList.map((account) => [account.id, account.name])),
  );
  const [cardDetails, setCardDetails] = useState<Record<string, { name: string; dueDay: string }>>(
    () => Object.fromEntries(cardList.map((card) => [card.id, { name: card.name, dueDay: String(card.due_day) }])),
  );
  const [previewOrder, setPreviewOrder] = useState<string[] | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [previewCardOrder, setPreviewCardOrder] = useState<string[] | null>(null);
  const [draggingCardId, setDraggingCardId] = useState<string | null>(null);
  const previewOrderRef = useRef<string[] | null>(null);
  const previewCardOrderRef = useRef<string[] | null>(null);
  const c = useC();
  const accountById = new Map(accountList.map((account) => [account.id, account]));
  const cardById = new Map(cardList.map((card) => [card.id, card]));
  const displayedAccounts = previewOrder
    ? previewOrder.map((id) => accountById.get(id)).filter((account): account is Account => account !== undefined)
    : accountList;
  const displayedCards = previewCardOrder
    ? previewCardOrder.map((id) => cardById.get(id)).filter((card): card is Card => card !== undefined)
    : cardList;

  useEffect(() => {
    setAccountNames((current) => {
      const next = { ...current };
      accountList.forEach((account) => {
        if (next[account.id] === undefined) next[account.id] = account.name;
      });
      return next;
    });
  }, [accountList]);

  useEffect(() => {
    setCardDetails((current) => {
      const next = { ...current };
      cardList.forEach((card) => {
        if (next[card.id] === undefined) next[card.id] = { name: card.name, dueDay: String(card.due_day) };
      });
      return next;
    });
  }, [cardList]);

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

  const startCardDrag = (cardId: string) => {
    const order = cardList.map((card) => card.id);
    previewCardOrderRef.current = order;
    setPreviewCardOrder(order);
    setDraggingCardId(cardId);
  };

  const dragCardTo = (cardId: string, targetIndex: number) => {
    const order = previewCardOrderRef.current;
    if (!order) return;
    const currentIndex = order.indexOf(cardId);
    if (currentIndex === -1 || currentIndex === targetIndex) return;
    const next = [...order];
    next.splice(currentIndex, 1);
    next.splice(targetIndex, 0, cardId);
    previewCardOrderRef.current = next;
    setPreviewCardOrder(next);
  };

  const finishCardDrag = () => {
    const order = previewCardOrderRef.current;
    previewCardOrderRef.current = null;
    setPreviewCardOrder(null);
    setDraggingCardId(null);
    if (!order) return;
    try {
      reorderCards(order);
    } catch (error) {
      Alert.alert('Could not arrange credit cards', error instanceof Error ? error.message : 'Something went wrong.');
    }
  };

  const cancelCardDrag = () => {
    previewCardOrderRef.current = null;
    setPreviewCardOrder(null);
    setDraggingCardId(null);
  };

  // Colors save right away, like reordering does, so they never sit in the unsaved-changes state.
  const pickAccountColor = (accountId: string, color: AccountColor) => {
    try {
      setAccountColor(accountId, color);
    } catch (error) {
      Alert.alert('Could not change color', error instanceof Error ? error.message : 'Something went wrong.');
    }
  };

  const pickCardColor = (cardId: string, color: AccountColor) => {
    try {
      setCardColor(cardId, color);
    } catch (error) {
      Alert.alert('Could not change color', error instanceof Error ? error.message : 'Something went wrong.');
    }
  };

  const hasAccountNameChanges = accountList.some(
    (account) => (accountNames[account.id] ?? account.name) !== account.name,
  );
  const changedCards = cardList
    .filter((card) => {
      const details = cardDetails[card.id] ?? { name: card.name, dueDay: String(card.due_day) };
      return details.name !== card.name || details.dueDay !== String(card.due_day);
    })
    .map((card) => ({
      id: card.id,
      name: cardDetails[card.id]?.name ?? card.name,
      dueDay: Number(cardDetails[card.id]?.dueDay ?? card.due_day),
    }));
  const hasCardChanges = changedCards.length > 0;
  const saveCardDetails = () => {
    try {
      updateCardDetails(changedCards);
      setCardDetails((current) => {
        const next = { ...current };
        changedCards.forEach(({ id, name, dueDay }) => {
          next[id] = { name: name.trim(), dueDay: String(dueDay) };
        });
        return next;
      });
      return true;
    } catch (error) {
      Alert.alert('Could not save credit cards', error instanceof Error ? error.message : 'Something went wrong.');
      return false;
    }
  };
  const hasUnsavedChanges = hasAccountNameChanges || hasCardChanges;

  const savePendingChanges = () => {
    if (hasAccountNameChanges && !saveAccountNames()) return false;
    return !hasCardChanges || saveCardDetails();
  };

  usePreventRemove(hasUnsavedChanges, ({ repeat }) => {
    Alert.alert('Unsaved changes', 'Save or discard your changes before leaving?', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setAccountNames(Object.fromEntries(accountList.map((account) => [account.id, account.name])));
          setCardDetails(Object.fromEntries(cardList.map((card) => [
            card.id,
            { name: card.name, dueDay: String(card.due_day) },
          ])));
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
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 2, marginBottom: 6 }}>
        <Txt bold>Accounts</Txt>
        <Pressable
          onPress={() => router.push('/new/account')}
          accessibilityRole="button"
          accessibilityLabel="Add account"
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            paddingHorizontal: 10,
            paddingVertical: 6,
            minHeight: 36,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: c.div,
            backgroundColor: c.surface,
            opacity: pressed ? 0.65 : 1,
          })}
        >
          <Ionicons name="add-outline" size={16} color={c.accent} />
          <Txt style={{ color: c.accent, fontSize: 13, fontWeight: '600' }}>Add account</Txt>
        </Pressable>
      </View>
      {accountList.length === 0 ? (
        <Empty text="No accounts yet." />
      ) : (
        <>
          <Txt sub style={{ fontSize: 12, marginBottom: 4 }}>Drag the handle to reorder. Tap a color to recolor; it saves right away.</Txt>
          {displayedAccounts.map((account, index) => (
            <DraggableAccountRow
              key={account.id}
              account={account}
              position={index}
              count={displayedAccounts.length}
              name={accountNames[account.id] ?? account.name}
              dragging={draggingId === account.id}
              onNameChange={(value) => setAccountNames((current) => ({ ...current, [account.id]: value }))}
              onColorChange={(color) => pickAccountColor(account.id, color)}
              onDragStart={() => startAccountDrag(account.id)}
              onDragTo={(targetIndex) => dragAccountTo(account.id, targetIndex)}
              onDragEnd={finishAccountDrag}
              onDragCancel={cancelAccountDrag}
            />
          ))}
          {hasAccountNameChanges && <Btn label="Save changes" onPress={saveAccountNames} />}
        </>
      )}

      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, marginBottom: 6 }}>
        <Txt bold>Credit cards</Txt>
        <Pressable
          onPress={() => router.push('/new/card')}
          accessibilityRole="button"
          accessibilityLabel="Add credit card"
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 5,
            paddingHorizontal: 10,
            paddingVertical: 6,
            minHeight: 36,
            borderRadius: 10,
            borderWidth: 1,
            borderColor: c.div,
            backgroundColor: c.surface,
            opacity: pressed ? 0.65 : 1,
          })}
        >
          <Ionicons name="add-outline" size={16} color={c.accent} />
          <Txt style={{ color: c.accent, fontSize: 13, fontWeight: '600' }}>Add credit card</Txt>
        </Pressable>
      </View>
      {cardList.length === 0 ? (
        <Empty text="No credit cards yet." />
      ) : (
        <>
          <Txt sub style={{ fontSize: 12, marginBottom: 4 }}>Drag the handle to reorder. Edit names and due days, and tap a color to recolor.</Txt>
          {displayedCards.map((card, index) => {
            const details = cardDetails[card.id] ?? { name: card.name, dueDay: String(card.due_day) };
            return (
              <DraggableCardRow
                key={card.id}
                card={card}
                position={index}
                count={displayedCards.length}
                name={details.name}
                dueDay={details.dueDay}
                dragging={draggingCardId === card.id}
                onDetailsChange={(next) => setCardDetails((current) => ({ ...current, [card.id]: next }))}
                onColorChange={(color) => pickCardColor(card.id, color)}
                onDragStart={() => startCardDrag(card.id)}
                onDragTo={(targetIndex) => dragCardTo(card.id, targetIndex)}
                onDragEnd={finishCardDrag}
                onDragCancel={cancelCardDrag}
              />
            );
          })}
          {hasCardChanges && <Btn label="Save changes" onPress={saveCardDetails} />}
        </>
      )}
    </Screen>
  );
}
