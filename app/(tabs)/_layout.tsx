import { Tabs } from 'expo-router';
import { ColorValue, Text, View } from 'react-native';
import { PrivacyToggle, ThemeToggle, useC } from '../../src/ui';

const TABS: [string, string][] = [
  ['index', 'Home'],
  ['accounts', 'Accounts'],
  ['jars', 'JARs'],
  ['budget', 'Budget'],
  ['activity', 'Activity'],
];

function TabIcon({ name, color }: { name: string; color: ColorValue }) {
  if (name === 'index') {
    return <Text style={{ color, fontSize: 19, lineHeight: 22 }}>⌂</Text>;
  }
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
  if (name === 'budget') {
    return (
      <View style={{ width: 19, height: 19, borderWidth: 1.5, borderColor: color, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color, fontSize: 12, fontWeight: '600', lineHeight: 15 }}>$</Text>
      </View>
    );
  }
  return (
    <View style={{ height: 18, flexDirection: 'row', alignItems: 'flex-end', gap: 2, borderBottomWidth: 1.5, borderColor: color, paddingHorizontal: 2 }}>
      <View style={{ width: 3, height: 6, backgroundColor: color }} />
      <View style={{ width: 3, height: 10, backgroundColor: color }} />
      <View style={{ width: 3, height: 15, backgroundColor: color }} />
    </View>
  );
}

export default function TabsLayout() {
  const c = useC();
  return (
    <Tabs
      screenOptions={{
        tabBarActiveTintColor: c.accent,
        tabBarInactiveTintColor: c.sub,
        tabBarStyle: { backgroundColor: c.surface },
        headerStyle: { backgroundColor: c.surface },
        headerTintColor: c.text,
        headerRight: () => (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <PrivacyToggle />
            <ThemeToggle />
          </View>
        ),
      }}
    >
      {TABS.map(([name, title]) => (
        <Tabs.Screen
          key={name}
          name={name}
          options={{
            title,
            tabBarIcon: ({ color }) => <TabIcon name={name} color={color} />,
            ...(name === 'activity' ? { headerRight: () => <ThemeToggle /> } : {}),
          }}
        />
      ))}
    </Tabs>
  );
}
