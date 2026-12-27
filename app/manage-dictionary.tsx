import { useState } from 'react';
import { Alert, Pressable, View } from 'react-native';
import { Stack } from 'expo-router';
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
      <Txt sub style={{ marginBottom: 8 }}>
        When a quick entry contains one of these words, the category is filled in for you.
        For example, “landers” → Grocery means “500 landers” is saved as Grocery.
      </Txt>

      <Card>
        <Field
          label="Word or phrase"
          value={keyword}
          onChangeText={setKeyword}
          placeholder="landers"
          autoCapitalize="none"
          autoCorrect={false}
        />
        <Txt sub style={{ fontSize: 13, marginBottom: 4 }}>Category</Txt>
        <Chips>
          {cats.map((cat) => (
            <Chip key={cat.id} label={cat.name} active={categoryId === cat.id} onPress={() => setCategoryId(cat.id)} />
          ))}
        </Chips>
        <Btn label={editing ? 'Update rule' : 'Add rule'} onPress={save} />
        {editing && <Btn ghost label="Cancel" onPress={reset} />}
      </Card>

      <Txt bold style={{ marginVertical: 8 }}>Your rules</Txt>
      {rules.length === 0 && <Empty text="No rules yet. Add one above." />}
      {rules.map((row) => (
        <Card key={row.keyword} style={{ padding: 12, marginBottom: 8 }}>
          <Pressable onPress={() => edit(row)} accessibilityRole="button" accessibilityLabel={`Edit ${row.keyword}`}>
            <Txt bold>{row.keyword}</Txt>
            {row.categoryName ? (
              <Txt sub style={{ fontSize: 13 }}>{`→ ${row.categoryName}`}</Txt>
            ) : (
              <Txt style={{ color: c.neg, fontSize: 13 }}>Category was removed. This rule is ignored.</Txt>
            )}
          </Pressable>
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', marginTop: 8 }}>
            <Btn small ghost label="Delete" onPress={() => remove(row)} />
          </View>
        </Card>
      ))}
    </Screen>
  );
}
