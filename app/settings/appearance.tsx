import { Stack } from 'expo-router';
import { Card, Chip, Chips, Screen, Txt, usePrivacy, useTheme } from '../../src/ui';

export default function AppearanceSettings() {
  const { mode, setMode } = useTheme();
  const { valuesHidden, setValuesHidden } = usePrivacy();

  return (
    <Screen>
      <Stack.Screen options={{ title: 'Appearance' }} />
      <Card>
        <Txt bold>Display values</Txt>
        <Txt sub style={{ marginVertical: 8 }}>Choose whether amounts are visible throughout the app.</Txt>
        <Chips>
          <Chip label="Show" active={!valuesHidden} onPress={() => setValuesHidden(false)} />
          <Chip label="Hide" active={valuesHidden} onPress={() => setValuesHidden(true)} />
        </Chips>
      </Card>
      <Card>
        <Txt bold>Theme</Txt>
        <Txt sub style={{ marginVertical: 8 }}>Choose the app theme.</Txt>
        <Chips>
          <Chip label="Light" active={mode === 'light'} onPress={() => setMode('light')} />
          <Chip label="Dark" active={mode === 'dark'} onPress={() => setMode('dark')} />
        </Chips>
      </Card>
    </Screen>
  );
}
