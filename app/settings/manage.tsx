import { Pressable, View } from 'react-native';
import { router, Stack } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Card, Screen, Txt, useC } from '../../src/ui';

// Same drawn icons as the floating tab bar (app/(tabs)/_layout.tsx) so the two screens match.
function ItemIcon({ name, color }: { name: string; color: string }) {
  if (name === 'accounts') {
    return (
      <View style={{ width: 19, height: 15, borderWidth: 1.5, borderColor: color, borderRadius: 3 }}>
        <View style={{ height: 1.5, backgroundColor: color, marginTop: 4 }} />
      </View>
    );
  }
  if (name === 'jars') {
    return (
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: 10, height: 3, borderWidth: 1.5, borderColor: color, borderRadius: 1 }} />
        <View style={{ width: 15, height: 13, borderWidth: 1.5, borderColor: color, borderRadius: 3 }} />
      </View>
    );
  }
  return <Ionicons name={name as keyof typeof Ionicons.glyphMap} size={18} color={color} />;
}

const sections = [
  {
    label: 'Money',
    items: [
      { label: 'Manage accounts', icon: 'accounts', route: '/manage-accounts' },
      { label: 'Manage JARs', icon: 'jars', route: '/manage-jars' },
      { label: 'Manage debts', icon: 'people-outline', route: '/debts' },
    ],
  },
  {
    label: 'Budget',
    items: [
      { label: 'Manage categories', icon: 'pricetags-outline', route: '/manage-categories' },
    ],
  },
  {
    label: 'Entry',
    items: [
      { label: 'Quick entry rules', icon: 'flash-outline', route: '/manage-dictionary' },
    ],
  },
] as const;

export default function ManageSettings() {
  const c = useC();
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Manage' }} />
      {sections.map((section) => (
        <View key={section.label}>
          <Txt sub style={{ fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.6, marginLeft: 4, marginBottom: 8 }}>
            {section.label}
          </Txt>
          <Card style={{ padding: 0, overflow: 'hidden' }}>
            {section.items.map((item, index) => (
              <Pressable
                key={item.route}
                onPress={() => router.push(item.route)}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 12,
                  paddingVertical: 14,
                  paddingHorizontal: 14,
                  backgroundColor: pressed ? c.bg : c.surface,
                  borderTopWidth: index === 0 ? 0 : 1,
                  borderTopColor: c.div,
                })}
              >
                <View style={{ width: 36, height: 36, borderRadius: 10, backgroundColor: c.bg, alignItems: 'center', justifyContent: 'center' }}>
                  <ItemIcon name={item.icon} color={c.accent} />
                </View>
                <Txt style={{ flex: 1 }}>{item.label}</Txt>
                <Ionicons name="chevron-forward" size={18} color={c.sub} />
              </Pressable>
            ))}
          </Card>
        </View>
      ))}
    </Screen>
  );
}
