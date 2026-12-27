import { router, Stack } from 'expo-router';
import { Btn, Card, Screen, Txt } from '../../src/ui';

export default function ManageSettings() {
  return (
    <Screen>
      <Stack.Screen options={{ title: 'Manage' }} />
      <Card>
        <Txt bold>Manage</Txt>
        <Txt sub style={{ marginVertical: 8 }}>Manage your accounts, JARs, debts, and budget categories.</Txt>
        <Btn label="Manage accounts" onPress={() => router.push('/manage-accounts')} />
        <Btn label="Manage JARs" onPress={() => router.push('/manage-jars')} />
        <Btn label="Manage debts" onPress={() => router.push('/debts')} />
        <Btn label="Manage categories" onPress={() => router.push('/manage-categories')} />
        <Btn label="Quick entry rules" onPress={() => router.push('/manage-dictionary')} />
      </Card>
    </Screen>
  );
}
