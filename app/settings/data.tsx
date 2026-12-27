import { useState } from 'react';
import { Alert } from 'react-native';
import { Stack } from 'expo-router';
import { exportBackup, restoreBackup } from '../../src/backup';
import { resetData } from '../../src/db';
import { Btn, Card, Screen, Txt } from '../../src/ui';

export default function DataSettings() {
  const [busy, setBusy] = useState(false);
  const [backupNote, setBackupNote] = useState('');
  const [resetNote, setResetNote] = useState('');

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
      'This clears all data on this device and restores the default Monthly Expenses and Emergency Funds JARs and categories. Transactions will be empty. Backup files and display preferences are kept.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reset data',
          style: 'destructive',
          onPress: () =>
            run(async () => {
              resetData();
              setResetNote('Data reset. Monthly Expenses, Emergency Funds, and the default categories are ready.');
            }, 'Reset data'),
        },
      ],
    );

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Data' }} />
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
