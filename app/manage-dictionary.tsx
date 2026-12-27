import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { categories } from '../src/db';
import { thisMonth } from '../src/money';
import { deleteDictionaryEntry, DictionaryRow, loadDictionary, setDictionaryEntry } from '../src/quick-entry-db';
import { validateRuleKeyword } from '../src/quick-entry';
import { useQuery } from '../src/store';
import { Btn, Card, Chip, Chips, Empty, Field, Screen, Txt, useC } from '../src/ui';

export default function ManageDictionary() {
  const c = useC();
  const rules = useQuery(() => loadDictionary());
  const cats = useQuery(() => categories(thisMonth()));

  // The rule being edited, by its stored keyword. Null when adding a new one.
  const [editing, setEditing] = useState<string | null>(null);
  const [keyword, setKeyword] = useState('');
  const [categoryId, setCategoryId] = useState<string | null>(null);

  const reset = () => {
    setEditing(null);
    setKeyword('');
    setCategoryId(null);
  };

  const save = () => {
    try {
      const clean = validateRuleKeyword(keyword);
      if (!categoryId) throw new Error('Choose a category.');
      // Renaming a keyword while editing replaces the old rule.
      if (editing && editing !== clean) deleteDictionaryEntry(editing);
      setDictionaryEntry(clean, categoryId);
      reset();
    } catch (e) {
      Alert.alert('Can’t save', e instanceof Error ? e.message : 'Something went wrong.');
    }
  };

  const edit = (row: DictionaryRow) => {
    setEditing(row.keyword);
    setKeyword(row.keyword);
    setCategoryId(row.categoryId);
  };

  const remove = (row: DictionaryRow) => {
    Alert.alert('Delete rule', `Delete “${row.keyword}”?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteDictionaryEntry(row.keyword);
          if (editing === row.keyword) reset();
        },
      },
    ]);
  };

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Quick entry rules' }} />
      <Txt sub style={{ fontSize: 14, lineHeight: 20, marginBottom: 16 }}>
        When a quick entry contains one of these words, the category is filled in for you.
        For example, “landers” → Grocery means “500 landers” is saved as Grocery.
      </Txt>

      <Card>
        <Txt bold style={{ marginBottom: 12 }}>{editing ? 'Edit rule' : 'New rule'}</Txt>
        <Field
          label="Word or phrase"
          value={keyword}
          onChangeText={setKeyword}
          placeholder="landers"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Txt sub style={{ fontSize: 13, marginBottom: 8 }}>Category</Txt>
        <Chips>
          {cats.map((cat) => (
            <Chip key={cat.id} label={cat.name} active={categoryId === cat.id} onPress={() => setCategoryId(cat.id)} />
          ))}
        </Chips>
        <Btn label={editing ? 'Update rule' : 'Add rule'} onPress={save} />
        {editing && <Btn ghost label="Cancel" onPress={reset} />}
      </Card>

      <Txt sub style={{ fontSize: 13, fontWeight: '600', letterSpacing: 0.5, marginTop: 8, marginBottom: 8 }}>
        {`YOUR RULES${rules.length ? ` (${rules.length})` : ''}`}
      </Txt>

      {rules.length === 0 && <Empty text="No rules yet. Add one above." />}

      {rules.map((row) => {
        const isEditing = editing === row.keyword;
        return (
          <Card
            key={row.keyword}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              paddingVertical: 12,
              paddingLeft: 14,
              paddingRight: 6,
              marginBottom: 8,
              borderWidth: 1,
              borderColor: isEditing ? c.accent : 'transparent',
            }}
          >
            <Pressable
              onPress={() => edit(row)}
              accessibilityRole="button"
              accessibilityLabel={`Edit ${row.keyword}`}
              style={({ pressed }) => ({ flex: 1, opacity: pressed ? 0.6 : 1 })}
            >
              <Txt bold>{row.keyword}</Txt>
              {row.categoryName ? (
                <Txt sub style={{ fontSize: 13, marginTop: 2 }}>
                  {'→ '}
                  <Txt style={{ color: c.accent, fontSize: 13, fontWeight: '600' }}>{row.categoryName}</Txt>
                </Txt>
              ) : (
                <Txt style={{ color: c.neg, fontSize: 13, marginTop: 2 }}>Category was removed. This rule is ignored.</Txt>
              )}
            </Pressable>

            <Pressable
              onPress={() => remove(row)}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={`Delete ${row.keyword}`}
              style={({ pressed }) => ({
                width: 40,
                height: 40,
                borderRadius: 20,
                alignItems: 'center',
                justifyContent: 'center',
                marginLeft: 8,
                backgroundColor: pressed ? c.div : 'transparent',
              })}
            >
              <Ionicons name="trash-outline" size={20} color={c.neg} />
            </Pressable>
          </Card>
        );
      })}
    </Screen>
  );
}
