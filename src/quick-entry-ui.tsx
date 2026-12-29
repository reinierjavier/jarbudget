// Quick entry: a bottom sheet opened from the "+" menu. Type an entry and press Done to save it.
// If the note, category, or account is missing or unclear, the sheet shows a confirmation view first.
import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { accounts, addExpense, cards, categories } from './db';
import { fmt, today, toDisplay } from './money';
import type { PaymentSource, QuickEntryDraft } from './quick-entry';
import { quickEntryDraft, rememberCategory, saveLastUsed } from './quick-entry-db';
import { Btn, Chip, Chips, Field, Txt, useC } from './ui';

type Pending = {
  draft: QuickEntryDraft;
  jarId: string;
  description: string;
  source: PaymentSource;
  categoryId: string | null;
  // True once the user picks a category in the confirmation view. Only then can it be learned.
  categoryTouched: boolean;
  // A word that matches more than one account or card. Cleared once the user picks a source.
  ambiguousWord: string | null;
  sourceTouched: boolean;
};

const categoryNote = (draft: QuickEntryDraft) => {
  switch (draft.categorySource) {
    case 'dictionary': return `from your rule “${draft.matchedKeyword}”`;
    case 'learned': return 'from a past choice';
    case 'typed': return 'typed in the entry';
    default: return 'pick one';
  }
};

// Writes one expense through the same addExpense the form uses, then updates the defaults.
function record(p: {
  draft: QuickEntryDraft;
  jarId: string;
  description: string;
  source: PaymentSource;
  categoryId: string | null;
  learn: boolean;
}) {
  addExpense({
    date: p.draft.date,
    description: p.description,
    amount: p.draft.amount,
    accountId: p.source.kind === 'account' ? p.source.id : null,
    cardId: p.source.kind === 'card' ? p.source.id : null,
    jarId: p.jarId,
    categoryId: p.categoryId,
    debtJarId: null,
    paidByPerson: false,
  });
  // Learn only a category the user picked where no rule applied. Rules are never overridden.
  if (p.learn && p.categoryId) rememberCategory(p.description, p.categoryId);
  saveLastUsed(p.source);
}

export function QuickEntrySheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const c = useC();
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [pending, setPending] = useState<Pending | null>(null);

  // Leaving the sheet drops any open confirmation, but keeps the typed text.
  useEffect(() => {
    if (!visible) setPending(null);
  }, [visible]);

  const accountList = accounts();
  const cardList = cards();
  const categoryList = categories(today().slice(0, 7));

  const submit = () => {
    if (!text.trim()) return;
    try {
      const draft = quickEntryDraft(text, today());
      if (!draft) throw new Error('Couldn’t find an amount. Try something like 500 landers.');
      if (draft.invalidDate) throw new Error(`“${draft.invalidDate}” isn’t a valid date. Use MM-DD-YYYY, e.g. 12-31-2026.`);
      if (!draft.jarId) throw new Error('Set a Budget JAR in JARs first.');
      if (!draft.paymentSource) throw new Error('Add an account or credit card first.');

      // Missing note or category, or an account word that matches more than one source: confirm first.
      if (!draft.description || draft.categoryId === null || draft.ambiguousWord) {
        setPending({
          draft,
          jarId: draft.jarId,
          description: draft.description,
          source: draft.paymentSource,
          categoryId: draft.categoryId,
          categoryTouched: false,
          ambiguousWord: draft.ambiguousWord,
          sourceTouched: false,
        });
        return;
      }

      record({
        draft,
        jarId: draft.jarId,
        description: draft.description,
        source: draft.paymentSource,
        categoryId: draft.categoryId,
        learn: false,
      });
      setText('');
      onClose();
    } catch (e) {
      Alert.alert('Can’t save', e instanceof Error ? e.message : 'Something went wrong.');
    }
  };

  const confirmPending = () => {
    if (!pending) return;
    try {
      if (!pending.description.trim()) throw new Error('Add a note for this expense.');
      record({
        draft: pending.draft,
        jarId: pending.jarId,
        description: pending.description.trim(),
        source: pending.source,
        categoryId: pending.categoryId,
        learn: pending.categoryTouched && pending.categoryId !== null && pending.draft.categorySource === null,
      });
      setPending(null);
      setText('');
      onClose();
    } catch (e) {
      Alert.alert('Can’t save', e instanceof Error ? e.message : 'Something went wrong.');
    }
  };

  const entryView = (
    <>
      <Txt bold style={{ fontSize: 18, marginBottom: 10 }}>Quick entry</Txt>
      <Field
        label="Entry"
        value={text}
        onChangeText={setText}
        onSubmitEditing={submit}
        returnKeyType="done"
        blurOnSubmit={false}
        placeholder="500 landers gcash"
        autoCapitalize="none"
        autoCorrect={false}
        autoFocus
      />
      <Txt sub style={{ fontSize: 12, marginTop: -6, marginBottom: 6 }}>
        Press Done to save. You’ll be asked to confirm only when the note, category, or account is missing.
      </Txt>
      <Btn label="Cancel" ghost onPress={onClose} />
    </>
  );

  const confirmView = pending && (
    <>
      <ScrollView style={{ flexShrink: 1 }} keyboardShouldPersistTaps="handled">
      <Txt bold style={{ fontSize: 18, marginBottom: 12 }}>Record expense</Txt>

      <Txt sub style={{ fontSize: 13 }}>Amount</Txt>
      <Txt bold style={{ fontSize: 16, marginBottom: 8 }}>{fmt(pending.draft.amount)}</Txt>

      <Txt sub style={{ fontSize: 13 }}>Date</Txt>
      <Txt style={{ marginBottom: 8 }}>{toDisplay(pending.draft.date)}</Txt>

      <Txt sub style={{ fontSize: 13 }}>JAR</Txt>
      <Txt style={{ marginBottom: 8 }}>Budget JAR</Txt>

      <Field
        label="Note"
        value={pending.description}
        onChangeText={(description) => setPending({ ...pending, description })}
        placeholder="Who or what was it for?"
      />

      <Txt sub style={{ fontSize: 13, marginBottom: 4 }}>Paid from</Txt>
      {pending.ambiguousWord && !pending.sourceTouched && (
        <Txt style={{ color: c.neg, fontSize: 13, marginBottom: 6 }}>
          {`“${pending.ambiguousWord}” matches more than one account or card. Choose one.`}
        </Txt>
      )}
      <Chips>
        {accountList.map((a) => (
          <Chip
            key={`a:${a.id}`}
            label={a.name}
            active={pending.source.kind === 'account' && pending.source.id === a.id}
            onPress={() => setPending({ ...pending, source: { kind: 'account', id: a.id }, sourceTouched: true })}
          />
        ))}
        {cardList.map((k) => (
          <Chip
            key={`c:${k.id}`}
            label={`${k.name} (card)`}
            active={pending.source.kind === 'card' && pending.source.id === k.id}
            onPress={() => setPending({ ...pending, source: { kind: 'card', id: k.id }, sourceTouched: true })}
          />
        ))}
      </Chips>

      <Txt sub style={{ fontSize: 13, marginBottom: 4, marginTop: 4 }}>
        {`Category${pending.categoryTouched || pending.categoryId ? '' : ` (${categoryNote(pending.draft)})`}`}
      </Txt>
      <Chips>
        <Chip
          label="No category"
          active={pending.categoryTouched && pending.categoryId === null}
          onPress={() => setPending({ ...pending, categoryId: null, categoryTouched: true })}
        />
        {categoryList.map((cat) => (
          <Chip
            key={cat.id}
            label={cat.name}
            active={pending.categoryId === cat.id}
            onPress={() => setPending({ ...pending, categoryId: cat.id, categoryTouched: true })}
          />
        ))}
      </Chips>

      </ScrollView>
      <View style={{ marginTop: 8 }}>
        <Btn label="Save expense" onPress={confirmPending} />
        <Btn ghost label="Back" onPress={() => setPending(null)} />
      </View>
    </>
  );

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={{ flex: 1, justifyContent: 'flex-end' }}
      >
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="Close quick entry"
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' }}
        />
        <View
          style={{
            backgroundColor: c.surface,
            borderTopLeftRadius: 20,
            borderTopRightRadius: 20,
            paddingHorizontal: 18,
            paddingTop: 18,
            paddingBottom: insets.bottom + 18,
            maxHeight: '85%',
          }}
        >
          {pending ? confirmView : entryView}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}
