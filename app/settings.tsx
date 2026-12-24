import { useState } from 'react';
import { Alert } from 'react-native';
import { router, Stack } from 'expo-router';
import { exportBackup, restoreBackup } from '../src/backup';
import { resetData } from '../src/db';
import { Btn, Card, Chip, Chips, Screen, Txt, usePrivacy, useTheme } from '../src/ui';

export default function Settings() {
  const [busy, setBusy] = useState(false);
  const [backupNote, setBackupNote] = useState('');
  const [resetNote, setResetNote] = useState('');
  const { mode, setMode } = useTheme();
  const { valuesHidden, setValuesHidden } = usePrivacy();

  const run = async (fn: () => Promise<void>, errorTitle = 'Backup') => {
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      Alert.alert(errorTitle, e instanceof Error ? e.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  };

  const backup = () =>
    run(async () => {
      await exportBackup();
      setBackupNote('Backup saved. Keep it somewhere safe.');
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
              setBackupNote(safety ? `Restored. Your previous data is saved as ${safety}.` : 'Restore cancelled.');
            }),
        },
      ],
    );

  const reset = () =>
    Alert.alert(
      'Reset all data?',
      'This clears all data on this device and restores the default Monthly Expenses JAR and categories. Transactions will be empty. Backup files and display preferences are kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset data',
          style: 'destructive',
          onPress: () =>
            run(async () => {
              resetData();
              setResetNote('Data reset. Monthly Expenses and the default categories are ready.');
            }, 'Reset data'),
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
        {backupNote !== '' && <Txt sub>{backupNote}</Txt>}
      </Card>
      <Card>
        <Txt bold>Reset data</Txt>
        <Txt sub style={{ marginVertical: 8 }}>Permanently clear all financial data stored in the app.</Txt>
        <Btn label={busy ? 'Working…' : 'Reset all data'} ghost onPress={reset} />
        {resetNote !== '' && <Txt sub>{resetNote}</Txt>}
      </Card>
    </Screen>
  );
}
