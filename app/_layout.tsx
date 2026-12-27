import { Stack } from 'expo-router';
import '../src/db'; // opens the database and creates the schema before any screen runs
import '../src/history'; // records changes to income and expenses
import { useC } from '../src/ui';

export default function Root() {
  const c = useC();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: c.surface },
        headerTintColor: c.accent,
        headerTitleStyle: { color: c.text },
        contentStyle: { backgroundColor: c.bg },
      }}
    >
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="new/[kind]" options={{ presentation: 'modal' }} />
      <Stack.Screen name="account/[id]" options={{ title: 'Account details' }} />
      <Stack.Screen name="jar/[id]" options={{ title: 'JAR details' }} />
      <Stack.Screen name="manage-jars" options={{ title: 'Manage JARs' }} />
      <Stack.Screen name="manage-accounts" options={{ title: 'Manage accounts and cards' }} />
      <Stack.Screen name="settings" options={{ title: 'Settings', headerBackTitle: 'Back' }} />
      <Stack.Screen name="debts" options={{ title: 'Debts' }} />
      <Stack.Screen name="categories" options={{ title: 'Categories' }} />
      <Stack.Screen name="history" options={{ title: 'Change history' }} />
    </Stack>
  );
}
