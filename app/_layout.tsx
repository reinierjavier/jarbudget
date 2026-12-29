import { Stack, usePathname } from 'expo-router';
import { View } from 'react-native';
import '../src/db'; // opens the database and creates the schema before any screen runs
import '../src/history'; // records changes to income and expenses
import { useC } from '../src/ui';
import { UndoBar } from '../src/undo-ui';

// Screens that show the floating tab bar.
const TAB_PATHS = ['/', '/accounts', '/jars', '/activity'];

export default function Root() {
  const c = useC();
  const pathname = usePathname();
  return (
    <View style={{ flex: 1 }}>
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.surface },
        headerTintColor: c.accent,
        headerTitleStyle: { color: c.text },
        contentStyle: { backgroundColor: c.bg },
        headerBackTitle: 'Back',
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="new/[kind]" options={{ presentation: 'modal' }} />
      <Stack.Screen name="account/[id]" options={{ title: 'Account details', headerBackTitle: 'Accounts' }} />
      <Stack.Screen name="jar/[id]" options={{ title: 'JAR details', headerBackTitle: 'JARs' }} />
      <Stack.Screen name="manage-jars" options={{ title: 'Manage JARs', headerBackTitle: 'Settings' }} />
      <Stack.Screen name="manage-accounts" options={{ title: 'Manage accounts and cards', headerBackTitle: 'Settings' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings' }} />
      <Stack.Screen name="settings/appearance" options={{ title: 'Appearance', headerBackTitle: 'Settings' }} />
      <Stack.Screen name="settings/manage" options={{ title: 'Manage', headerBackTitle: 'Settings' }} />
      <Stack.Screen name="settings/data" options={{ title: 'Data', headerBackTitle: 'Settings' }} />
      <Stack.Screen name="debts" options={{ title: 'Debts' }} />
      <Stack.Screen name="budget" options={{ title: 'Budget', headerBackTitle: 'JARs' }} />
      <Stack.Screen name="manage-categories" options={{ title: 'Manage categories', headerBackTitle: 'Settings' }} />
      <Stack.Screen name="manage-dictionary" options={{ title: 'Quick entry rules', headerBackTitle: 'Settings' }} />
      <Stack.Screen name="history" options={{ title: 'Change history' }} />
    </Stack>
    <UndoBar aboveTabBar={TAB_PATHS.includes(pathname)} />
    </View>
  );
}
