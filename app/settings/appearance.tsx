import { Stack } from 'expo-router';
import { Pressable, View } from 'react-native';
import { Card, Row, Screen, Txt, useC, usePrivacy, useTheme } from '../../src/ui';

function RoundToggle({ value, onChange, label }: { value: boolean; onChange: (next: boolean) => void; label: string }) {
  const c = useC();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={label}
      style={{ width: 56, height: 32, borderRadius: 16, padding: 3, justifyContent: 'center', backgroundColor: value ? c.accent : c.div }}
    >
      <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: c.surface, alignSelf: value ? 'flex-end' : 'flex-start' }} />
    </Pressable>
  );
}

export default function AppearanceSettings() {
  const { mode, setMode } = useTheme();
  const { valuesHidden, setValuesHidden } = usePrivacy();

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Appearance' }} />
      <Card>
        <Row
          left={
            <>
              <Txt bold>Display values</Txt>
              <Txt sub style={{ fontSize: 13, marginTop: 2 }}>Show amounts throughout the app.</Txt>
            </>
          }
          right={<RoundToggle value={!valuesHidden} onChange={(show) => setValuesHidden(!show)} label="Display values" />}
        />
      </Card>
      <Card>
        <Row
          left={
            <>
              <Txt bold>Dark theme</Txt>
              <Txt sub style={{ fontSize: 13, marginTop: 2 }}>Use the dark app theme.</Txt>
            </>
          }
          right={<RoundToggle value={mode === 'dark'} onChange={(dark) => setMode(dark ? 'dark' : 'light')} label="Dark theme" />}
        />
      </Card>
    </Screen>
  );
}
