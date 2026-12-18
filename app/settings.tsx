import { useState } from 'react';
import { Alert } from 'react-native';
import { Stack } from 'expo-router';
import { exportBackup, restoreBackup } from '../src/backup';
import { Btn, Card, Screen, Txt } from '../src/ui';

export default function Settings() {
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');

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
      <Stack.Screen options={{ title: 'Backup and restore' }} />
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
