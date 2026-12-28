import { useEffect, useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { getPendingUndo, subscribeUndo, undoDelete } from './undo';
import { useC } from './ui';

// Snackbar shown above the floating tab bar after a delete. Shown on the tab screens only.
export function UndoBar() {
  const c = useC();
  const insets = useSafeAreaInsets();
  const [pending, setPending] = useState(getPendingUndo());

  useEffect(() => subscribeUndo(() => setPending(getPendingUndo())), []);

  if (!pending) return null;

  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', left: 16, right: 16, bottom: insets.bottom + 84 }}>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          backgroundColor: c.text,
          borderRadius: 12,
          paddingVertical: 12,
          paddingHorizontal: 14,
        }}
      >
        <Text numberOfLines={1} style={{ flex: 1, marginRight: 12, color: c.bg }}>
          {`Deleted “${pending.label}”`}
        </Text>
        <Pressable
          onPress={() => {
            try {
              undoDelete();
            } catch (e) {
              Alert.alert('Can’t undo', e instanceof Error ? e.message : 'Something went wrong.');
            }
          }}
          accessibilityRole="button"
          accessibilityLabel="Undo delete"
        >
          <Text style={{ color: c.accent, fontWeight: '600' }}>Undo</Text>
        </Pressable>
      </View>
    </View>
  );
}
