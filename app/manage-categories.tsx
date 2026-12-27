import { useEffect, useRef, useState } from 'react';
import { Alert, PanResponder, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { router, Stack, usePreventRemove } from 'expo-router';
import { categories, reorderCategories, updateCategoryDetails } from '../src/db';
import type { Category } from '../src/db';
import { parseMoney, thisMonth } from '../src/money';
import { useQuery } from '../src/store';
import { Btn, Card, Empty, MonthBar, Screen, Txt, useC } from '../src/ui';

type CategoryDetails = { name: string; budget: string };
const CATEGORY_ROW_HEIGHT = 58;

const budgetInput = (budget: number | null) => budget == null ? '' : (budget / 100).toFixed(2);
const initialDetails = (items: Category[]) => Object.fromEntries(
  items.map((category) => [category.id, { name: category.name, budget: budgetInput(category.budget) }]),
);

function DraggableCategoryRow({
  category,
  position,
  count,
  detail,
  dragging,
  onDetailsChange,
  onDragStart,
  onDragTo,
  onDragEnd,
  onDragCancel,
}: {
  category: Category;
  position: number;
  count: number;
  detail: CategoryDetails;
  dragging: boolean;
  onDetailsChange: (details: CategoryDetails) => void;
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
      const index = Math.max(0, Math.min(total - 1, startPosition.current + Math.round(gesture.dy / CATEGORY_ROW_HEIGHT)));
      onDragTo(index);
    },
    onPanResponderRelease: () => propsRef.current.onDragEnd(),
    onPanResponderTerminate: () => propsRef.current.onDragCancel(),
    onPanResponderTerminationRequest: () => false,
  })).current;

  return (
    <View style={{
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      padding: 8,
      borderBottomWidth: position < count - 1 ? 1 : 0,
      borderBottomColor: c.div,
      backgroundColor: dragging ? c.surface : 'transparent',
      opacity: dragging ? 0.85 : 1,
    }}>
      <View
        {...panResponder.panHandlers}
        accessible
        accessibilityRole="button"
        accessibilityLabel={`Reorder ${category.name}`}
        accessibilityHint="Drag up or down to change category order."
        style={{ width: 30, height: 42, alignItems: 'center', justifyContent: 'center' }}
      >
        <Ionicons name="reorder-three-outline" size={22} color={c.sub} />
      </View>
      <TextInput
        value={detail.name}
        onChangeText={(name) => onDetailsChange({ ...detail, name })}
        accessibilityLabel={`Category name for ${category.name}`}
        placeholder="Category name"
        placeholderTextColor={c.sub}
        style={{ flex: 2, minWidth: 0, color: c.text, backgroundColor: c.bg, borderRadius: 8, padding: 10, fontSize: 16 }}
      />
      <TextInput
        value={detail.budget}
        onChangeText={(budget) => onDetailsChange({ ...detail, budget })}
        accessibilityLabel={`Monthly budget for ${category.name}`}
        keyboardType="decimal-pad"
        placeholder="0.00"
        placeholderTextColor={c.sub}
        style={{ flex: 1, minWidth: 0, color: c.text, backgroundColor: c.bg, borderRadius: 8, padding: 10, fontSize: 16 }}
      />
    </View>
  );
}

export default function ManageCategories() {
  const [month, setMonth] = useState(thisMonth());
  const items = useQuery(() => categories(month), [month]);
  const [details, setDetails] = useState<Record<string, CategoryDetails>>(() => initialDetails(items));
  const [previewOrder, setPreviewOrder] = useState<string[] | null>(null);
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const previewOrderRef = useRef<string[] | null>(null);
  const c = useC();

  useEffect(() => {
    setDetails((current) => {
      const next = { ...current };
      items.forEach((category) => {
        if (next[category.id] === undefined) {
          next[category.id] = { name: category.name, budget: budgetInput(category.budget) };
        }
      });
      return next;
    });
  }, [items]);

  const detailFor = (category: Category) => details[category.id] ?? {
    name: category.name,
    budget: budgetInput(category.budget),
  };
  const changedItems = items.filter((category) => {
    const detail = detailFor(category);
    return detail.name !== category.name || detail.budget !== budgetInput(category.budget);
  });
  const hasChanges = changedItems.length > 0;

  const saveChanges = () => {
    try {
      const updates = changedItems.map((category) => {
        const detail = detailFor(category);
        const budget = detail.budget.trim() ? parseMoney(detail.budget) : null;
        if (budget === null && detail.budget.trim()) throw new Error('Enter a budget like 1,234.50.');
        return { id: category.id, name: detail.name, budget };
      });
      updateCategoryDetails(updates, month);
      setDetails((current) => ({
        ...current,
        ...Object.fromEntries(updates.map(({ id, name, budget }) => [
          id,
          { name: name.trim(), budget: budgetInput(budget) },
        ])),
      }));
      return true;
    } catch (error) {
      Alert.alert('Could not save categories', error instanceof Error ? error.message : 'Something went wrong.');
      return false;
    }
  };

  const resetChanges = () => setDetails(initialDetails(items));
  const startDrag = (categoryId: string) => {
    const order = items.map((category) => category.id);
    previewOrderRef.current = order;
    setPreviewOrder(order);
    setDraggingId(categoryId);
  };
  const dragTo = (categoryId: string, targetIndex: number) => {
    const order = previewOrderRef.current;
    if (!order) return;
    const currentIndex = order.indexOf(categoryId);
    if (currentIndex === -1 || currentIndex === targetIndex) return;
    const next = [...order];
    next.splice(currentIndex, 1);
    next.splice(targetIndex, 0, categoryId);
    previewOrderRef.current = next;
    setPreviewOrder(next);
  };
  const finishDrag = () => {
    const order = previewOrderRef.current;
    previewOrderRef.current = null;
    setPreviewOrder(null);
    setDraggingId(null);
    if (!order) return;
    try {
      reorderCategories(order);
    } catch (error) {
      Alert.alert('Could not arrange categories', error instanceof Error ? error.message : 'Something went wrong.');
    }
  };
  const cancelDrag = () => {
    previewOrderRef.current = null;
    setPreviewOrder(null);
    setDraggingId(null);
  };

  const categoryById = new Map(items.map((category) => [category.id, category]));
  const displayedItems = previewOrder
    ? previewOrder.map((id) => categoryById.get(id)).filter((category): category is Category => category !== undefined)
    : items;

  const selectMonth = (nextMonth: string) => {
    if (!hasChanges) {
      setDetails(initialDetails(categories(nextMonth)));
      setMonth(nextMonth);
      return;
    }
    Alert.alert('Unsaved changes', 'Save or discard your category changes before changing months?', [
      { text: 'Keep editing', style: 'cancel' },
      {
        text: 'Discard',
        style: 'destructive',
        onPress: () => {
          setDetails(initialDetails(categories(nextMonth)));
          setMonth(nextMonth);
        },
      },
      {
        text: 'Save',
        onPress: () => {
          if (saveChanges()) {
            setDetails(initialDetails(categories(nextMonth)));
            setMonth(nextMonth);
          }
        },
      },
    ]);
  };

  usePreventRemove(hasChanges, ({ repeat }) => {
    Alert.alert('Unsaved changes', 'Save or discard your category changes before leaving?', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => { resetChanges(); repeat(); } },
      { text: 'Save', onPress: () => { if (saveChanges()) repeat(); } },
    ]);
  });

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Manage categories' }} />
      <MonthBar value={month} onChange={selectMonth} />
      {items.length > 0 && (
        <Txt sub style={{ fontSize: 12, marginBottom: 4 }}>Drag the handle to reorder categories.</Txt>
      )}
      {items.length === 0 ? (
        <Empty text="No categories yet. Add one to start tracking category budgets." />
      ) : (
        <Card style={{ padding: 0, overflow: 'hidden' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, padding: 8, borderBottomWidth: 1, borderBottomColor: c.div }}>
            <View style={{ width: 30 }} />
            <Txt sub style={{ flex: 2, fontSize: 13 }}>Category name</Txt>
            <Txt sub style={{ flex: 1, fontSize: 13 }}>Budget</Txt>
          </View>
          {displayedItems.map((category, index) => {
            return (
              <DraggableCategoryRow
                key={category.id}
                category={category}
                position={index}
                count={displayedItems.length}
                detail={detailFor(category)}
                dragging={draggingId === category.id}
                onDetailsChange={(next) => setDetails((current) => ({
                  ...current,
                  [category.id]: next,
                }))}
                onDragStart={() => startDrag(category.id)}
                onDragTo={(targetIndex) => dragTo(category.id, targetIndex)}
                onDragEnd={finishDrag}
                onDragCancel={cancelDrag}
              />
            );
          })}
        </Card>
      )}
      {hasChanges && <Btn label="Save changes" onPress={saveChanges} />}
      <Btn label="Add category" onPress={() => router.push(`/new/category?month=${month}`)} />
    </Screen>
  );
}
