import { useState } from 'react';
import { Alert } from 'react-native';
import { router, Stack } from 'expo-router';
import { exportBackup, restoreBackup } from '../src/backup';
import { Btn, Card, Chip, Chips, Screen, Txt, usePrivacy, useTheme } from '../src/ui';

export default function Settings() {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const { mode, setMode } = useTheme();
  const { valuesHidden, setValuesHidden } = usePrivacy();

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert('Backup', e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const backup = () =>
    run(async () => {
      await exportBackup();
      setNote('Backup saved. Keep it somewhere safe.');
    });

  const restore = () =>
    Alert.alert(
      'Restore from backup?',
      'This replaces all data on this device. A copy of your current data is saved first.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Restore',
          style: 'destructive',
          onPress: () =>
            run(async () => {
              const safety = await restoreBackup();
              setNote(safety ? `Restored. Your previous data is saved as ${safety}.` : 'Restore cancelled.');
            }),
        },
      ],
    );

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Settings' }} />
      <Card>
        <Txt bold>Display values</Txt>
        <Txt sub style={{ marginVertical: 8 }}>Choose whether amounts are visible throughout the app.</Txt>
        <Chips>
          <Chip label="Show" active={!valuesHidden} onPress={() => setValuesHidden(false)} />
          <Chip label="Hide" active={valuesHidden} onPress={() => setValuesHidden(true)} />
        </Chips>
      </Card>
      <Card>
        <Txt bold>Appearance</Txt>
        <Txt sub style={{ marginVertical: 8 }}>Choose the app theme.</Txt>
        <Chips>
          <Chip label="Light" active={mode === 'light'} onPress={() => setMode('light')} />
          <Chip label="Dark" active={mode === 'dark'} onPress={() => setMode('dark')} />
        </Chips>
      </Card>
      <Card>
        <Txt bold>Manage</Txt>
        <Txt sub style={{ marginVertical: 8 }}>Manage your accounts, JARs, debts, and budget categories.</Txt>
        <Btn label="Manage accounts" onPress={() => router.push('/manage-accounts')} />
        <Btn label="Manage JARs" onPress={() => router.push('/manage-jars')} />
        <Btn label="Manage debts" onPress={() => router.push('/debts')} />
        <Btn label="Manage categories" onPress={() => router.push('/categories')} />
      </Card>
      <Card>
        <Txt bold>Backup</Txt>
        <Txt sub style={{ marginVertical: 8 }}>Data stays on this device. Back up before reinstalling the app or changing phones.</Txt>
        <Btn label={busy ? 'Working…' : 'Back up now'} onPress={backup} />
        <Btn label="Restore from backup" ghost onPress={restore} />
        {note !== '' && <Txt sub>{note}</Txt>}
      </Card>
    </Screen>
  );
}
