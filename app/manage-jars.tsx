import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { router, usePreventRemove } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { archiveJar, jars, restoreJar, saveJarDetails, setBudgetJar, UNALLOC } from '../src/db';
import type { Jar } from '../src/db';
import { fmt, parseMoney, thisMonth } from '../src/money';
import { useQuery } from '../src/store';
import { Btn, Card, Empty, MonthBar, Screen, Txt, useC } from '../src/ui';

const targetText = (amount: number | null) => amount == null ? '' : fmt(amount).slice(1);
type JarDraft = { name: string; type: 'rollover' | 'fixed'; target: string };
const draftFor = (jar: Jar): JarDraft => ({
  name: jar.name,
  type: jar.type === 'fixed' ? 'fixed' : 'rollover',
  target: targetText(jar.target),
});
const isRegular = (jar: Jar) => jar.id !== UNALLOC && jar.is_debt !== 1;

function Chip({ label, selected, onPress, role, accessibilityLabel }: {
  label: string;
  selected: boolean;
  onPress: () => void;
  role: 'radio' | 'button';
  accessibilityLabel: string;
}) {
  const c = useC();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole={role}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: selected, selected }}
      style={{
        borderWidth: 1,
        borderColor: selected ? c.accent : c.div,
        backgroundColor: selected ? c.accent : 'transparent',
        borderRadius: 14,
        paddingVertical: 4,
        paddingHorizontal: 8,
      }}
    >
      <Text style={{ color: selected ? c.onAccent : c.text, fontSize: 12 }}>{label}</Text>
    </Pressable>
  );
}

export default function ManageJars() {
  const [month, setMonth] = useState(thisMonth());
  const items = useQuery(() => jars(month, true).filter(isRegular), [month]);
  const activeItems = items.filter((jar) => jar.is_archived !== 1);
  const [drafts, setDrafts] = useState<Record<string, JarDraft>>(() => Object.fromEntries(
    activeItems.map((jar) => [jar.id, draftFor(jar)]),
  ));
  const c = useC();

  useEffect(() => {
    setDrafts((current) => {
      const next = { ...current };
      activeItems.forEach((jar) => {
        if (next[jar.id] === undefined) next[jar.id] = draftFor(jar);
      });
      return next;
    });
  }, [items]);

  const draftOf = (jar: Jar) => drafts[jar.id] ?? draftFor(jar);
  const updateDraft = (jar: Jar, patch: Partial<JarDraft>) => setDrafts((current) => ({
    ...current,
    [jar.id]: { ...(current[jar.id] ?? draftFor(jar)), ...patch },
  }));

  const changedItems = activeItems.filter((jar) => {
    const draft = draftOf(jar);
    const base = draftFor(jar);
    return draft.name !== base.name || draft.type !== base.type || draft.target !== base.target;
  });
  const hasChanges = changedItems.length > 0;

  const resetChanges = (nextItems: Jar[]) => {
    setDrafts(Object.fromEntries(nextItems.map((jar) => [jar.id, draftFor(jar)])));
  };

  const saveChanges = () => {
    try {
      const updates = changedItems.map((jar) => {
        const draft = draftOf(jar);
        if (!draft.name.trim()) throw new Error('Every JAR needs a name.');
        const value = draft.target.trim();
        const amount = value ? parseMoney(value) : null;
        if (value && amount === null) throw new Error('Enter a target like 1,234.50.');
        return { jar, name: draft.name.trim(), type: draft.type, target: amount };
      });
      updates.forEach(({ jar, name, type, target }) => {
        saveJarDetails(jar.id, month, { name, type, target });
      });
      setDrafts((current) => ({
        ...current,
        ...Object.fromEntries(updates.map(({ jar, name, type, target }) => [
          jar.id,
          { name, type, target: targetText(target) },
        ])),
      }));
      return true;
    } catch (error) {
      Alert.alert('Could not save JARs', error instanceof Error ? error.message : 'Something went wrong.');
      return false;
    }
  };

  const loadMonth = (nextMonth: string) => {
    resetChanges(jars(nextMonth, true).filter((jar) => isRegular(jar) && jar.is_archived !== 1));
    setMonth(nextMonth);
  };

  const selectMonth = (nextMonth: string) => {
    if (!hasChanges) {
      loadMonth(nextMonth);
      return;
    }
    Alert.alert('Unsaved changes', 'Save or discard your JAR changes before changing months?', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => loadMonth(nextMonth) },
      { text: 'Save', onPress: () => { if (saveChanges()) loadMonth(nextMonth); } },
    ]);
  };

  usePreventRemove(hasChanges, ({ repeat }) => {
    Alert.alert('Unsaved changes', 'Save or discard your JAR changes before leaving?', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => { resetChanges(activeItems); repeat(); } },
      { text: 'Save', onPress: () => { if (saveChanges()) repeat(); } },
    ]);
  });

  const chooseBudget = (jarId: string) => {
    try {
      setBudgetJar(jarId, month);
    } catch (error) {
      Alert.alert('Could not change Budget JAR', error instanceof Error ? error.message : 'Something went wrong.');
    }
  };

  const archive = (jar: Jar) => {
    if (jar.is_budget === 1) {
      Alert.alert('Change the Budget JAR first', 'Choose another active JAR as the Budget JAR before archiving this one.');
      return;
    }
    Alert.alert(
      'Archive JAR?',
      `${jar.name} will be hidden from ${month} onward. Its history and balances will be kept.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Archive',
          style: 'destructive',
          onPress: () => {
            try {
              archiveJar(jar.id, month);
            } catch (error) {
              Alert.alert('Could not archive JAR', error instanceof Error ? error.message : 'Something went wrong.');
            }
          },
        },
      ],
    );
  };

  const restore = (jar: Jar) => {
    Alert.alert(
      'Restore JAR?',
      `${jar.name} will be available from ${month} onward.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          onPress: () => {
            try {
              restoreJar(jar.id, month);
              setDrafts((current) => ({
                ...current,
                [jar.id]: draftFor(jar),
              }));
            } catch (error) {
              Alert.alert('Could not restore JAR', error instanceof Error ? error.message : 'Something went wrong.');
            }
          },
        },
      ],
    );
  };

  return (
    <Screen>
      <MonthBar value={month} onChange={selectMonth} />
      {items.length === 0 ? (
        <Empty text="No regular JARs to manage here. Debt JARs are managed from the JARs page." />
      ) : (
        <>
          {activeItems.length > 0 && (
            <Txt sub style={{ fontSize: 12, marginBottom: 4 }}>Edit names, targets and types, then tap Save changes.</Txt>
          )}
          {activeItems.length === 0 && <Empty text="No active JARs for this month." />}
          {items.map((jar) => {
            const archived = jar.is_archived === 1;
            const draft = draftOf(jar);
            return (
              <Card key={jar.id} style={{ padding: 12 }}>
                {archived ? (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                    <View style={{ flex: 1 }}>
                      <Txt bold>{jar.name}</Txt>
                      <Txt sub style={{ fontSize: 13 }}>Archived</Txt>
                    </View>
                    <Pressable
                      onPress={() => restore(jar)}
                      accessibilityRole="button"
                      accessibilityLabel={`Restore ${jar.name}`}
                      style={({ pressed }) => ({
                        width: 36,
                        height: 36,
                        borderRadius: 18,
                        alignItems: 'center',
                        justifyContent: 'center',
                        backgroundColor: c.bg,
                        opacity: pressed ? 0.65 : 1,
                      })}
                    >
                      <Ionicons name="arrow-undo-outline" size={20} color={c.accent} />
                    </Pressable>
                  </View>
                ) : (
                  <>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <TextInput
                        value={draft.name}
                        onChangeText={(name) => updateDraft(jar, { name })}
                        accessibilityLabel={`JAR name for ${jar.name}`}
                        placeholder="JAR name"
                        placeholderTextColor={c.sub}
                        style={{
                          flex: 1,
                          minWidth: 50,
                          height: 36,
                          borderRadius: 8,
                          paddingHorizontal: 8,
                          backgroundColor: c.bg,
                          color: c.text,
                          fontSize: 15,
                          fontWeight: '600',
                        }}
                      />
                      <TextInput
                        value={draft.target}
                        onChangeText={(target) => updateDraft(jar, { target })}
                        onEndEditing={({ nativeEvent }) => {
                          const amount = parseMoney(nativeEvent.text);
                          if (amount !== null) updateDraft(jar, { target: targetText(amount) });
                        }}
                        accessibilityLabel={`Monthly target for ${draft.name || jar.name}`}
                        keyboardType="decimal-pad"
                        placeholder="Target"
                        placeholderTextColor={c.sub}
                        style={{
                          width: 96,
                          height: 36,
                          borderRadius: 8,
                          paddingHorizontal: 8,
                          backgroundColor: c.bg,
                          color: c.text,
                          fontSize: 14,
                          textAlign: 'right',
                          fontVariant: ['tabular-nums'],
                        }}
                      />
                    </View>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8, flexWrap: 'wrap' }}>
                      {(['rollover', 'fixed'] as const).map((type) => (
                        <Chip
                          key={type}
                          role="radio"
                          label={type === 'fixed' ? 'Fixed payment' : 'Rollover'}
                          accessibilityLabel={`${type === 'fixed' ? 'Fixed payment' : 'Rollover'} JAR type`}
                          selected={draft.type === type}
                          onPress={() => updateDraft(jar, { type })}
                        />
                      ))}
                      <Chip
                        role="button"
                        label={jar.is_budget === 1 ? 'Budget JAR' : 'Set as Budget JAR'}
                        accessibilityLabel={jar.is_budget === 1 ? `${jar.name} is the Budget JAR` : `Set ${jar.name} as the Budget JAR`}
                        selected={jar.is_budget === 1}
                        onPress={() => jar.is_budget !== 1 && chooseBudget(jar.id)}
                      />
                      <View style={{ flex: 1 }} />
                      <Pressable
                        onPress={() => archive(jar)}
                        accessibilityRole="button"
                        accessibilityLabel={`Archive ${jar.name}`}
                        style={({ pressed }) => ({
                          width: 32,
                          height: 32,
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: pressed ? 0.65 : 1,
                        })}
                      >
                        <Ionicons name="archive-outline" size={20} color={c.sub} />
                      </Pressable>
                    </View>
                  </>
                )}
              </Card>
            );
          })}
        </>
      )}
      {hasChanges && <Btn label="Save changes" onPress={saveChanges} />}
      <Btn label="Add JAR" onPress={() => router.push('/new/jar')} />
    </Screen>
  );
}
