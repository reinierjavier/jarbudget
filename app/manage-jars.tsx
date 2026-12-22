import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { archiveJar, jars, restoreJar, saveJarTarget, setBudgetJar, UNALLOC } from '../src/db';
import { parseMoney, thisMonth } from '../src/money';
import { useQuery } from '../src/store';
import { Btn, Card, Empty, MonthBar, Row, Screen, Txt, useC } from '../src/ui';

export default function ManageJars() {
  const [month, setMonth] = useState(thisMonth());
  const items = useQuery(() => jars(month, true).filter((jar) => jar.id !== UNALLOC), [month]);
  const activeItems = items.filter((jar) => jar.is_archived !== 1);
  const budgetJar = activeItems.find((jar) => jar.is_budget === 1);
  const [choosingBudget, setChoosingBudget] = useState(false);
  const [targets, setTargets] = useState<Record<string, string>>(() => Object.fromEntries(
    activeItems.map((jar) => [jar.id, jar.target == null ? '' : (jar.target / 100).toFixed(2)]),
  ));
  const c = useC();

  useEffect(() => {
    setTargets((current) => {
      const next = { ...current };
      activeItems.forEach((jar) => {
        if (next[jar.id] === undefined) next[jar.id] = jar.target == null ? '' : (jar.target / 100).toFixed(2);
      });
      return next;
    });
  }, [items]);

  const changeMonth = (nextMonth: string) => {
    const nextItems = jars(nextMonth, true).filter((jar) => jar.id !== UNALLOC && jar.is_archived !== 1);
    setTargets(Object.fromEntries(nextItems.map((jar) => [jar.id, jar.target == null ? '' : (jar.target / 100).toFixed(2)])));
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

  const saveTarget = (jarId: string) => {
    const value = targets[jarId]?.trim() ?? '';
    const amount = value ? parseMoney(value) : null;
    if (value && amount === null) {
      Alert.alert('Invalid target', 'Enter an amount like 1,234.50.');
      return;
    }
    try {
      saveJarTarget(jarId, month, amount);
      setTargets((current) => ({ ...current, [jarId]: amount == null ? '' : (amount / 100).toFixed(2) }));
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
              setTargets((current) => ({
                ...current,
                [jar.id]: jar.target == null ? '' : (jar.target / 100).toFixed(2),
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
                    <Text numberOfLines={1} style={{ flex: 1, minWidth: 0, color: c.text, fontSize: 16, fontWeight: '600' }}>
                      {jar.name}
                    </Text>
                    <TextInput
                      value={targets[jar.id] ?? ''}
                      onChangeText={(value) => setTargets((current) => ({ ...current, [jar.id]: value }))}
                      accessibilityLabel={`Monthly target for ${jar.name}`}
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
                        onPress={() => saveTarget(jar.id)}
                        accessibilityRole="button"
                        accessibilityLabel={`Save monthly target for ${jar.name}`}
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
              </Card>
            );
          })}
        </>
      )}
      <Btn label="Add JAR" onPress={() => router.push('/new/jar')} />
    </Screen>
  );
}
