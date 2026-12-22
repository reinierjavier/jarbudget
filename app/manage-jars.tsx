import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { archiveJar, jars, restoreJar, saveJarDetails, setBudgetJar, UNALLOC } from '../src/db';
import type { Jar } from '../src/db';
import { fmt, parseMoney, thisMonth } from '../src/money';
import { useQuery } from '../src/store';
import { Btn, Card, Empty, MonthBar, Row, Screen, Txt, useC } from '../src/ui';

const targetText = (amount: number | null) => amount == null ? '' : fmt(amount).slice(1);
type JarDraft = { name: string; type: 'rollover' | 'fixed'; target: string };
const draftFor = (jar: Jar): JarDraft => ({
  name: jar.name,
  type: jar.type === 'fixed' ? 'fixed' : 'rollover',
  target: targetText(jar.target),
});

export default function ManageJars() {
  const [month, setMonth] = useState(thisMonth());
  const items = useQuery(() => jars(month, true).filter((jar) => jar.id !== UNALLOC), [month]);
  const activeItems = items.filter((jar) => jar.is_archived !== 1);
  const budgetJar = activeItems.find((jar) => jar.is_budget === 1);
  const [choosingBudget, setChoosingBudget] = useState(false);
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

  const changeMonth = (nextMonth: string) => {
    const nextItems = jars(nextMonth, true).filter((jar) => jar.id !== UNALLOC && jar.is_archived !== 1);
    setDrafts(Object.fromEntries(nextItems.map((jar) => [jar.id, draftFor(jar)])));
    setMonth(nextMonth);
    setChoosingBudget(false);
  };

  const chooseBudget = (jarId: string) => {
    try {
      setBudgetJar(jarId, month);
      setChoosingBudget(false);
    } catch (error) {
      Alert.alert('Could not change Budget JAR', error instanceof Error ? error.message : 'Something went wrong.');
    }
  };

  const saveDetails = (jarId: string) => {
    const draft = drafts[jarId];
    if (!draft?.name.trim()) {
      Alert.alert('Name required', 'Enter a name for the JAR.');
      return;
    }
    const value = draft.target.trim();
    const amount = value ? parseMoney(value) : null;
    if (value && amount === null) {
      Alert.alert('Invalid target', 'Enter an amount like 1,234.50.');
      return;
    }
    try {
      saveJarDetails(jarId, month, { name: draft.name, type: draft.type, target: amount });
      setDrafts((current) => ({
        ...current,
        [jarId]: { ...draft, name: draft.name.trim(), target: targetText(amount) },
      }));
    } catch (error) {
      Alert.alert('Could not save target', error instanceof Error ? error.message : 'Something went wrong.');
    }
  };

  const archive = (jar: typeof items[number]) => {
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

  const restore = (jar: typeof items[number]) => {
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
      <MonthBar value={month} onChange={changeMonth} />
      {items.length === 0 ? (
        <Empty text="No JARs yet." />
      ) : (
        <>
          <Card style={{ padding: 12 }}>
            <Row
              left={
                <View>
                  <Txt sub style={{ fontSize: 13 }}>Budget JAR</Txt>
                  <Txt bold>{budgetJar?.name ?? 'Choose a JAR'}</Txt>
                </View>
              }
              right={
                <Btn
                  label={choosingBudget ? 'Cancel' : budgetJar ? 'Change' : 'Choose'}
                  small
                  ghost
                  onPress={() => setChoosingBudget((value) => !value)}
                />
              }
            />
            {choosingBudget && activeItems.map((jar) => (
              <Pressable
                key={jar.id}
                onPress={() => chooseBudget(jar.id)}
                accessibilityRole="button"
                accessibilityLabel={jar.is_budget === 1 ? `${jar.name}, current Budget JAR` : `Set ${jar.name} as Budget JAR`}
                style={{ paddingTop: 10 }}
              >
                <Row
                  left={<Txt bold>{jar.name}</Txt>}
                  right={<Txt style={{ color: c.accent, fontSize: 13, fontWeight: '600' }}>
                    {jar.is_budget === 1 ? 'Current' : 'Set as Budget JAR'}
                  </Txt>}
                />
              </Pressable>
            ))}
          </Card>

          {activeItems.length === 0 && <Empty text="No active JARs for this month." />}
          {items.map((jar) => {
            const archived = jar.is_archived === 1;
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
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <TextInput
                      value={drafts[jar.id]?.name ?? jar.name}
                      onChangeText={(name) => setDrafts((current) => ({
                        ...current,
                        [jar.id]: { ...(current[jar.id] ?? draftFor(jar)), name },
                      }))}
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
                      value={drafts[jar.id]?.target ?? targetText(jar.target)}
                      onChangeText={(target) => setDrafts((current) => ({
                        ...current,
                        [jar.id]: { ...(current[jar.id] ?? draftFor(jar)), target },
                      }))}
                      onEndEditing={({ nativeEvent }) => {
                        const amount = parseMoney(nativeEvent.text);
                        if (amount !== null) {
                          setDrafts((current) => ({
                            ...current,
                            [jar.id]: { ...(current[jar.id] ?? draftFor(jar)), target: targetText(amount) },
                          }));
                        }
                      }}
                      accessibilityLabel={`Monthly target for ${drafts[jar.id]?.name ?? jar.name}`}
                      keyboardType="decimal-pad"
                      placeholder="Target"
                      placeholderTextColor={c.sub}
                      style={{
                        width: 88,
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
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
                      <Pressable
                        onPress={() => saveDetails(jar.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Save changes to ${drafts[jar.id]?.name ?? jar.name}`}
                        style={({ pressed }) => ({
                          width: 32,
                          height: 36,
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: pressed ? 0.65 : 1,
                        })}
                      >
                        <Ionicons name="save-outline" size={20} color={c.accent} />
                      </Pressable>
                      <Pressable
                        onPress={() => archive(jar)}
                        accessibilityRole="button"
                        accessibilityLabel={`Archive ${jar.name}`}
                        style={({ pressed }) => ({
                          width: 32,
                          height: 36,
                          alignItems: 'center',
                          justifyContent: 'center',
                          opacity: pressed ? 0.65 : 1,
                        })}
                      >
                        <Ionicons name="archive-outline" size={20} color={c.sub} />
                      </Pressable>
                    </View>
                  </View>
                )}
                {!archived && (
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 6 }}>
                    <Txt sub style={{ fontSize: 12 }}>Type</Txt>
                    {(['rollover', 'fixed'] as const).map((type) => {
                        const selected = (drafts[jar.id]?.type ?? draftFor(jar).type) === type;
                        const label = type === 'fixed' ? 'Fixed payment' : 'Rollover';
                        return (
                          <Pressable
                            key={type}
                            onPress={() => setDrafts((current) => ({
                              ...current,
                              [jar.id]: { ...(current[jar.id] ?? draftFor(jar)), type },
                            }))}
                            accessibilityRole="radio"
                            accessibilityLabel={`${label} JAR type`}
                            accessibilityState={{ checked: selected }}
                            style={{
                              borderWidth: 1,
                              borderColor: selected ? c.accent : c.div,
                              backgroundColor: selected ? c.accent : 'transparent',
                              borderRadius: 14,
                              paddingVertical: 4,
                              paddingHorizontal: 10,
                            }}
                          >
                            <Text style={{ color: selected ? c.onAccent : c.text, fontSize: 12 }}>{label}</Text>
                          </Pressable>
                        );
                    })}
                  </View>
                )}
              </Card>
            );
          })}
        </>
      )}
      <Btn label="Add JAR" onPress={() => router.push('/new/jar')} />
    </Screen>
  );
}
