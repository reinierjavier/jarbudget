import { Pressable, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card, Screen, Txt, useC } from '../src/ui';

const sections = [
  { label: 'Appearance', route: '/settings/appearance' },
  { label: 'Manage', route: '/settings/manage' },
  { label: 'Data', route: '/settings/data' },
] as const;

export default function Settings() {
  const c = useC();
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Settings' }} />
      <Card style={{ padding: 0, overflow: 'hidden' }}>
        {sections.map((section, index) => (
          <Pressable
            key={section.route}
            onPress={() => router.push(section.route)}
            accessibilityRole="button"
            accessibilityLabel={section.label}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingVertical: 14,
              paddingHorizontal: 14,
              backgroundColor: pressed ? c.bg : c.surface,
              borderTopWidth: index === 0 ? 0 : 1,
              borderTopColor: c.div,
            })}
          >
            <Txt>{section.label}</Txt>
            <Ionicons name="chevron-forward" size={18} color={c.sub} />
          </Pressable>
        ))}
      </Card>
    </Screen>
  );
}
