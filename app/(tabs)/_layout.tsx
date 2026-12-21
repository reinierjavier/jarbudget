import { Tabs } from 'expo-router';
import { ThemeToggle, useC } from '../../src/ui';

const TABS: [string, string][] = [
  ['index', 'Home'], ['accounts', 'Accounts'], ['jars', 'JARs'], ['budget', 'Budget'], ['activity', 'Activity'],
];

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
        headerRight: () => <ThemeToggle />,
      }}
    >
      {TABS.map(([name, title]) => (
        <Tabs.Screen key={name} name={name} options={{ title }} />
      ))}
    </Tabs>
  );
}
