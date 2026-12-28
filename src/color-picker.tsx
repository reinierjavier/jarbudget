import { useState } from 'react';
import { Modal, Pressable, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ACCOUNT_COLOR_KEYS, ACCOUNT_COLORS, AccountColor } from './account-colors';
import { useC } from './ui';

// A color dot that sits inside a name field. Tapping it opens a small popup of color dots.
export function ColorPicker({ value, onChange, label }: { value: AccountColor; onChange: (color: AccountColor) => void; label: string }) {
  const c = useC();
  const [open, setOpen] = useState(false);
  const current = ACCOUNT_COLORS[value];

  const choose = (key: AccountColor) => {
    setOpen(false);
    if (key !== value) onChange(key);
  };

  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`Color for ${label}. Tap to change.`}
        hitSlop={6}
        style={({ pressed }) => ({
          width: 24,
          height: 24,
          marginRight: 4,
          borderRadius: 12,
          alignItems: 'center',
          justifyContent: 'center',
          opacity: pressed ? 0.7 : 1,
        })}
      >
        <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: current.bg, borderWidth: 1, borderColor: c.div }} />
      </Pressable>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable
          onPress={() => setOpen(false)}
          accessibilityRole="button"
          accessibilityLabel="Close color picker"
          style={{ flex: 1, backgroundColor: 'rgba(0,0,0,0.35)', alignItems: 'center', justifyContent: 'center' }}
        >
          <Pressable
            onPress={() => {}}
            style={{
              width: 200,
              padding: 14,
              borderRadius: 18,
              backgroundColor: c.surface,
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 10,
            }}
          >
            {ACCOUNT_COLOR_KEYS.map((key) => {
              const option = ACCOUNT_COLORS[key];
              const selected = key === value;
              return (
                <Pressable
                  key={key}
                  onPress={() => choose(key)}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${option.label}${selected ? ', selected' : ''}`}
                  style={{
                    width: 36,
                    height: 36,
                    borderRadius: 18,
                    backgroundColor: option.bg,
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderWidth: selected ? 2 : 1,
                    borderColor: selected ? c.text : c.div,
                  }}
                >
                  {selected && <Ionicons name="checkmark" size={16} color={option.fg} />}
                </Pressable>
              );
            })}
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

// The same colors laid out inline, for forms that ask for a color as part of entering something new.
export function ColorSwatchRow({ value, onChange, label }: { value: AccountColor; onChange: (color: AccountColor) => void; label: string }) {
  const c = useC();
  return (
    <View accessibilityLabel={label} style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
      {ACCOUNT_COLOR_KEYS.map((key) => {
        const option = ACCOUNT_COLORS[key];
        const selected = key === value;
        return (
          <Pressable
            key={key}
            onPress={() => onChange(key)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={`${option.label}${selected ? ', selected' : ''}`}
            style={{
              width: 36,
              height: 36,
              borderRadius: 18,
              backgroundColor: option.bg,
              alignItems: 'center',
              justifyContent: 'center',
              borderWidth: selected ? 2 : 1,
              borderColor: selected ? c.text : c.div,
            }}
          >
            {selected && <Ionicons name="checkmark" size={16} color={option.fg} />}
          </Pressable>
        );
      })}
    </View>
  );
}
