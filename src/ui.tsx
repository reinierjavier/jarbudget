import { ReactNode, useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, TextInputProps, TextStyle,
  useColorScheme, View, ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getSetting, setSetting, Tx } from './db';
import { deleteWithUndo } from './undo';
import { fmt, monthLabel, shiftMonth, toDisplay } from './money';

type ThemeMode = 'light' | 'dark';

const savedTheme = getSetting('theme');
let themePreference: ThemeMode | null =
  savedTheme === 'light' || savedTheme === 'dark' ? savedTheme : null;
const themeListeners = new Set<() => void>();
let valuesHidden = getSetting('values_hidden') === 'true';
const privacyListeners = new Set<() => void>();

export function useTheme() {
  const systemTheme = useColorScheme();
  const [, rerender] = useState(0);

  useEffect(() => {
    const listener = () => rerender((value) => value + 1);
    themeListeners.add(listener);
    return () => {
      themeListeners.delete(listener);
    };
  }, []);

  const mode: ThemeMode = themePreference ?? (systemTheme === 'dark' ? 'dark' : 'light');
  const setMode = (next: ThemeMode) => {
    themePreference = next;
    setSetting('theme', next);
    themeListeners.forEach((listener) => listener());
  };
  const toggleTheme = () => {
    setMode(mode === 'dark' ? 'light' : 'dark');
  };

  return { mode, setMode, toggleTheme };
}

export function usePrivacy() {
  const [, rerender] = useState(0);

  useEffect(() => {
    const listener = () => rerender((value) => value + 1);
    privacyListeners.add(listener);
    return () => {
      privacyListeners.delete(listener);
    };
  }, []);

  const setValuesHidden = (next: boolean) => {
    valuesHidden = next;
    setSetting('values_hidden', String(valuesHidden));
    privacyListeners.forEach((listener) => listener());
  };
  const toggleValues = () => setValuesHidden(!valuesHidden);

  const formatAmount = (value: number) => valuesHidden ? '••••' : fmt(value);
  return { valuesHidden, setValuesHidden, toggleValues, formatAmount };
}

export function ThemeToggle() {
  const { mode, toggleTheme } = useTheme();
  const c = useC();
  return (
    <Pressable
      onPress={toggleTheme}
      accessibilityRole="button"
      accessibilityLabel={mode === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 8,
        backgroundColor: c.surface,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      {mode === 'dark' ? (
        <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: c.text }}>
          <View style={{ position: 'absolute', top: -2, left: 6, width: 13, height: 13, borderRadius: 7, backgroundColor: c.surface }} />
        </View>
      ) : (
        <View style={{ width: 16, height: 16, alignItems: 'center', justifyContent: 'center' }}>
          {([
            [0.5, 7.5, '0deg'],
            [2.5, 11.5, '45deg'],
            [6.5, 13.5, '90deg'],
            [10.5, 11.5, '135deg'],
            [12.5, 7.5, '180deg'],
            [10.5, 3.5, '225deg'],
            [6.5, 1.5, '270deg'],
            [2.5, 3.5, '315deg'],
          ] as const).map(([top, left, rotation], index) => (
            <View
              key={index}
              style={{
                position: 'absolute',
                top,
                left,
                width: 1,
                height: 3,
                borderRadius: 0.5,
                backgroundColor: c.text,
                transform: [{ rotate: rotation }],
              }}
            />
          ))}
          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c.text }} />
        </View>
      )}
    </Pressable>
  );
}

export function PrivacyToggle() {
  const { valuesHidden, toggleValues } = usePrivacy();
  const c = useC();
  return (
    <Pressable
      onPress={toggleValues}
      accessibilityRole="button"
      accessibilityLabel={valuesHidden ? 'Show values' : 'Hide values'}
      accessibilityState={{ selected: valuesHidden }}
      style={({ pressed }) => ({
        width: 36,
        height: 36,
        borderRadius: 18,
        alignItems: 'center',
        justifyContent: 'center',
        marginRight: 4,
        backgroundColor: c.surface,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Ionicons
        name={valuesHidden ? 'eye-off-outline' : 'eye-outline'}
        size={20}
        color={c.text}
      />
    </Pressable>
  );
}

// Light and dark palette from PRD section 23.
export function useC() {
  const { mode } = useTheme();
  const dark = mode === 'dark';
  return dark
    ? { bg: '#121417', surface: '#1B1F24', text: '#E9EBEE', sub: '#9AA3AE', div: '#2A3038', accent: '#8FB8A6', pos: '#8FC7AE', neg: '#D9907F', warn: '#E1B25B', onAccent: '#121417' }
    : { bg: '#F7F6F3', surface: '#FFFFFF', text: '#1F2327', sub: '#5F6672', div: '#E7E5E0', accent: '#4A7564', pos: '#3F7A63', neg: '#A4584A', warn: '#9A6B12', onAccent: '#FFFFFF' };
}

// The floating tab bar (see app/(tabs)/_layout.tsx) sits over the bottom of the screen:
// its bottom gap (12) + island height (60) + breathing room. Scrolling content must clear it.
const FLOATING_BAR_CLEARANCE = 12 + 60 + 24;

export function Screen({ children }: { children: ReactNode }) {
  const c = useC();
  const insets = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: c.bg }}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      keyboardVerticalOffset={Platform.OS === 'ios' ? 88 : 0}
    >
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + FLOATING_BAR_CLEARANCE }}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  const c = useC();
  return <View style={[{ backgroundColor: c.surface, borderRadius: 14, padding: 14, marginBottom: 12 }, style]}>{children}</View>;
}

export function Txt({ children, sub, big, bold, style }: { children?: ReactNode; sub?: boolean; big?: boolean; bold?: boolean; style?: TextStyle }) {
  const c = useC();
  return <Text style={[{ color: sub ? c.sub : c.text, fontSize: big ? 28 : 16, fontWeight: bold ? '600' : '400' }, style]}>{children}</Text>;
}

export function Money({ value, sign, big, neutral, tone, maskable = true }: { value: number; sign?: boolean; big?: boolean; neutral?: boolean; tone?: 'pos' | 'neg'; maskable?: boolean }) {
  const c = useC();
  const { valuesHidden } = usePrivacy();
  // tone overrides the sign-based color, for amounts that are always positive but have a direction (e.g. "You owe").
  const color = tone ? c[tone] : neutral || value === 0 ? c.sub : value > 0 ? c.pos : c.neg;
  return (
    <Text style={{ color, fontSize: big ? 28 : 16, fontWeight: '600', fontVariant: ['tabular-nums'] }}>
      {maskable && valuesHidden ? '••••' : fmt(value, sign)}
    </Text>
  );
}

export function Row({ left, right }: { left: ReactNode; right?: ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
      <View style={{ flex: 1 }}>{left}</View>
      {right}
    </View>
  );
}

export function FundingProgress({ funded, target }: { funded: number; target: number }) {
  const c = useC();
  const percentage = target > 0 ? Math.round((funded / target) * 100) : 0;
  const progress = Math.min(100, Math.max(0, percentage));
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 }}>
      <View
        accessibilityRole="progressbar"
        accessibilityLabel={`${percentage}% funded`}
        accessibilityValue={{ min: 0, max: 100, now: progress }}
        style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: c.div, overflow: 'hidden' }}
      >
        <View style={{ width: `${progress}%`, height: '100%', backgroundColor: c.accent }} />
      </View>
      <Txt sub style={{ width: 82, fontSize: 13, textAlign: 'right', fontVariant: ['tabular-nums'] }}>
        {`${percentage}% Funded`}
      </Txt>
    </View>
  );
}

export function Btn({ label, onPress, ghost, small }: { label: string; onPress: () => void; ghost?: boolean; small?: boolean }) {
  const c = useC();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => ({
        backgroundColor: ghost ? 'transparent' : c.accent,
        borderWidth: ghost ? 1 : 0, borderColor: c.accent, borderRadius: 12,
        paddingVertical: small ? 8 : 12, paddingHorizontal: 14, alignItems: 'center', marginBottom: 10,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ color: ghost ? c.accent : c.onAccent, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );
}

export function QuickAction({
  label,
  icon,
  accessibilityLabel,
  onPress,
  tone = 'neutral',
}: {
  label: string;
  icon: string;
  accessibilityLabel: string;
  onPress: () => void;
  tone?: 'positive' | 'negative' | 'neutral';
}) {
  const c = useC();
  const actionColor = tone === 'positive' ? c.pos : tone === 'negative' ? c.neg : c.sub;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => ({
        flex: 1,
        minWidth: 0,
        alignItems: 'center',
        justifyContent: 'center',
        paddingVertical: 9,
        borderRadius: 12,
        borderWidth: 1,
        borderColor: tone === 'neutral' ? c.div : actionColor,
        backgroundColor: c.surface,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <Text style={{ color: actionColor, fontSize: 18, lineHeight: 20 }}>{icon}</Text>
      <Text style={{ color: c.text, fontSize: 12 }}>{label}</Text>
    </Pressable>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const c = useC();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={{ paddingVertical: 8, paddingHorizontal: 12, borderRadius: 20, borderWidth: 1, borderColor: active ? c.accent : c.div, backgroundColor: active ? c.accent : 'transparent', marginRight: 8, marginBottom: 8 }}
    >
      <Text style={{ color: active ? c.onAccent : c.text }}>{label}</Text>
    </Pressable>
  );
}

export function Chips({ children }: { children: ReactNode }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>{children}</View>;
}

export function Field(props: TextInputProps & { label: string; value: string; onChangeText: (s: string) => void }) {
  const c = useC();
  const { label, ...input } = props;
  return (
    <View style={{ marginBottom: 12 }}>
      <Txt sub style={{ fontSize: 13, marginBottom: 4 }}>{label}</Txt>
      <TextInput
        placeholderTextColor={c.sub}
        accessibilityLabel={label}
        style={{ color: c.text, backgroundColor: c.bg, borderRadius: 10, padding: 12, fontSize: 16 }}
        {...input}
      />
    </View>
  );
}

// Same as Field, but the label sits to the left of the input on one row.
export function InlineField(props: TextInputProps & { label: string; value: string; onChangeText: (s: string) => void }) {
  const c = useC();
  const { label, ...input } = props;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 12 }}>
      <Txt sub style={{ fontSize: 13, width: 110 }}>{label}</Txt>
      <TextInput
        placeholderTextColor={c.sub}
        accessibilityLabel={label}
        style={{ flex: 1, color: c.text, backgroundColor: c.bg, borderRadius: 10, padding: 12, fontSize: 16 }}
        {...input}
      />
    </View>
  );
}

export function Empty({ text }: { text: string }) {
  return <Card><Txt sub>{text}</Txt></Card>;
}

export function MonthBar({ value, onChange }: { value: string; onChange: (m: string) => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
      <Btn small ghost label="‹" onPress={() => onChange(shiftMonth(value, -1))} />
      <Txt bold>{monthLabel(value)}</Txt>
      <Btn small ghost label="›" onPress={() => onChange(shiftMonth(value, 1))} />
    </View>
  );
}

export const KIND_LABEL: Record<string, string> = {
  income: 'Income', expense: 'Expense', transfer: 'Transfer', allocation: 'Transfer', opening: 'Opening balance',
  card_payment: 'Card payment', debt_payment_out: 'Debt settlement', debt_payment_in: 'Debt settlement',
  debt_offset: 'Debt offset',
};

// Bottom sheet for row actions. Unlike Alert.alert, it has no button limit, so it behaves the same on iOS and Android.
export type SheetAction = { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void };
export function ActionSheet({ visible, title, message, actions, onClose }: {
  visible: boolean;
  title: string;
  message?: string;
  actions: SheetAction[];
  onClose: () => void;
}) {
  const c = useC();
  const insets = useSafeAreaInsets();
  const all: SheetAction[] = [...actions, { text: 'Cancel', style: 'cancel' }];
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.35)' }}>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Close" style={{ flex: 1 }} />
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
          <Txt bold style={{ fontSize: 17 }}>{title}</Txt>
          {message ? <Txt sub style={{ fontSize: 14, marginTop: 4 }}>{message}</Txt> : null}
          <ScrollView style={{ marginTop: 8 }}>
            {all.map((action) => (
              <Pressable
                key={action.text}
                onPress={() => {
                  onClose();
                  action.onPress?.();
                }}
                accessibilityRole="button"
                accessibilityLabel={action.text}
                style={({ pressed }) => ({
                  paddingVertical: 14,
                  borderTopWidth: 1,
                  borderTopColor: c.div,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <Text
                  style={{
                    color: action.style === 'destructive' ? c.neg : action.style === 'cancel' ? c.sub : c.text,
                    fontSize: 16,
                    fontWeight: action.style === 'cancel' ? '600' : '500',
                    textAlign: 'center',
                  }}
                >
                  {action.text}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

// One transaction row. Tap for Edit (income and expense) or Delete. Deletion recalculates every balance.
export function TxRow({ t, maskable = true, compact = false, singleLine = false, dayOnly = false, grouped = false, aligned = false, monthDay = false, hideDate = false, shortTransfer = false, hideExpenseAccount = false, standardSpacing = false, jarContextId }: { t: Tx; maskable?: boolean; compact?: boolean; singleLine?: boolean; dayOnly?: boolean; grouped?: boolean; aligned?: boolean; monthDay?: boolean; hideDate?: boolean; shortTransfer?: boolean; hideExpenseAccount?: boolean; standardSpacing?: boolean; jarContextId?: string }) {
  const { valuesHidden } = usePrivacy();
  const c = useC();
  const transferDetail = t.kind === 'transfer' && t.account_name && t.to_account_name
    ? shortTransfer
      ? `${t.account_name} → ${t.to_account_name}`
      : `Transfer from ${t.account_name} to ${t.to_account_name}`
    : null;
  const jarTransferDetail = t.kind === 'allocation' && t.jar_name && t.to_jar_name
    ? shortTransfer
      ? `${t.jar_name} → ${t.to_jar_name}`
      : `Transfer from ${t.jar_name} to ${t.to_jar_name}`
    : null;
  const detail = [
    transferDetail,
    jarTransferDetail,
    !transferDetail && !jarTransferDetail && (
      t.kind === 'expense'
        ? (hideExpenseAccount ? t.card_name : t.account_name ?? t.card_name)
        : t.account_name
    ),
    !jarContextId && !transferDetail && !jarTransferDetail && t.jar_name,
    t.category_name,
    t.debt_person_name && (t.kind === 'expense'
      ? t.paid_by_person === 1
        ? `You owe ${t.debt_person_name}`
        : `${t.debt_person_name} owes you`
      : `Debt · ${t.debt_person_name}`),
  ].filter(Boolean).join(' · ');
  const date = monthDay ? t.date.slice(5).replace('-', '/') : toDisplay(t.date);
  const subtitle = [hideDate ? null : date, detail || null].filter(Boolean).join(' · ');
  const title = (t.kind === 'debt_payment_out' || t.kind === 'debt_payment_in') && t.debt_person_name
    ? `Debt settlement with ${t.debt_person_name}`
    : t.description || KIND_LABEL[t.kind];
  const jarTransferAmount = jarContextId && t.kind === 'allocation'
    ? jarContextId === t.jar_id
      ? -t.amount
      : jarContextId === t.to_jar_id
        ? t.amount
        : 0
    : null;
  const signed = jarTransferAmount !== null
    ? jarTransferAmount
    : t.kind === 'income' || t.kind === 'debt_payment_in'
      ? t.amount
      : t.kind === 'expense' || t.kind === 'debt_payment_out' ? -t.amount : 0;
  const unpaid = t.kind === 'expense' && t.unpaid_card_charge === 1;
  const unpaidDebt = t.kind === 'expense' && t.unpaid_debt_transaction === 1;
  const paidDebt = t.kind === 'expense' && t.paid_debt_transaction === 1;
  const run = (fn: () => void) => {
    try {
      fn();
    } catch (e) {
      Alert.alert('Can’t change this', e instanceof Error ? e.message : 'Something went wrong.');
    }
  };
  const [sheetOpen, setSheetOpen] = useState(false);
  const buildActions = () => {
    const buttons: { text: string; style?: 'destructive' | 'cancel'; onPress?: () => void }[] = [];
    if (['income', 'expense', 'transfer', 'allocation'].includes(t.kind)) {
      const duplicateKind = t.kind === 'allocation' ? 'allocate' : t.kind;
      buttons.push({
        text: 'Duplicate',
        onPress: () => router.push(`/new/${duplicateKind}?duplicate=${t.id}&month=${t.date.slice(0, 7)}`),
      });
    }
    if (t.kind === 'income' || t.kind === 'expense') {
      if (!paidDebt) buttons.push({ text: 'Edit', onPress: () => router.push(`/new/${t.kind}?id=${t.id}`) });
      if (!paidDebt) buttons.push({ text: 'Delete', style: 'destructive', onPress: () => run(() => deleteWithUndo(t.id, title)) });
      buttons.push({ text: 'History', onPress: () => router.push(`/history?tx=${t.id}`) });
    }
    if (t.kind !== 'income' && t.kind !== 'expense' && !paidDebt) {
      buttons.push({ text: 'Delete', style: 'destructive', onPress: () => run(() => deleteWithUndo(t.id, title)) });
    }
    return buttons;
  };
  const onPress = () => setSheetOpen(true);
  const sheetMessage = paidDebt
    ? 'This expense has been settled. Duplicate it or delete the debt payment to unlock editing.'
    : title;
  return (
    <>
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}${unpaid ? ', unpaid card charge' : ''}${unpaidDebt ? ', unpaid debt transaction' : ''}, ${maskable && valuesHidden ? 'hidden amount' : fmt(t.amount)}`}
    >
      <Card
        style={{
          borderRadius: grouped || aligned ? 0 : 14,
          backgroundColor: grouped || aligned ? 'transparent' : undefined,
          padding: standardSpacing ? 14 : aligned ? 0 : grouped ? 4 : singleLine ? 4 : compact ? 8 : 14,
          marginBottom: standardSpacing ? 8 : aligned ? 4 : grouped ? 0 : singleLine ? 2 : compact ? 4 : 8,
        }}
      >
        <Row
          left={
            singleLine ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Text numberOfLines={1} ellipsizeMode="tail" style={{ flexShrink: 1, color: c.text, fontSize: 16, fontWeight: '600' }}>
                  {dayOnly && <Text style={{ color: c.sub, fontWeight: '400' }}>{`${Number(t.date.slice(-2))} · `}</Text>}
                  <Text style={{ color: c.text, fontWeight: '600' }}>{title}</Text>
                  {transferDetail && <Text style={{ color: c.sub, fontWeight: '400' }}>{` · ${transferDetail}`}</Text>}
                  {jarTransferDetail && <Text style={{ color: c.sub, fontWeight: '400' }}>{` · ${jarTransferDetail}`}</Text>}
                  {!transferDetail && !jarTransferDetail && !dayOnly && <Text style={{ color: c.sub, fontWeight: '400' }}>{` · ${t.category_name ?? 'No category'}`}</Text>}
                  {!transferDetail && !jarTransferDetail && (t.account_name || t.card_name) && (
                    <Text style={{ color: c.sub, fontWeight: '400' }}>{` · ${t.account_name ?? t.card_name}`}</Text>
                  )}
                </Text>
                {unpaid && !singleLine && (
                  <Ionicons
                    name="alert-circle-outline"
                    size={16}
                    color={c.neg}
                    accessibilityLabel="Unpaid card charge"
                  />
                )}
              </View>
            ) : (
              <>
                <Txt bold>{title}</Txt>
                <Txt sub style={{ fontSize: 13 }}>{subtitle}</Txt>
              </>
            )
          }
          right={
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              {unpaidDebt && <Txt style={{ color: c.neg, fontSize: 12, fontWeight: '600' }}>Unpaid</Txt>}
              {unpaid && (
                <Ionicons
                  name="alert-circle-outline"
                  size={16}
                  color={c.neg}
                  accessibilityLabel="Unpaid card charge"
                />
              )}
              {signed !== 0
                ? <Money value={signed} sign maskable={maskable} />
                : <Money value={t.amount} neutral maskable={maskable} />}
            </View>
          }
        />
      </Card>
    </Pressable>
    <ActionSheet
      visible={sheetOpen}
      title={KIND_LABEL[t.kind]}
      message={sheetMessage}
      actions={buildActions()}
      onClose={() => setSheetOpen(false)}
    />
    </>
  );
}
