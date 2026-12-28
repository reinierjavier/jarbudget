import { useEffect, useState } from 'react';
import { router, Tabs, usePathname } from 'expo-router';
import type { BottomTabBarProps } from 'expo-router/build/layouts/Tabs';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useC, useTheme } from '../../src/ui';
import { QuickEntrySheet } from '../../src/quick-entry-ui';
import { UndoBar } from '../../src/undo-ui';

const TABS: [string, string][] = [
  ['index', 'Home'],
  ['accounts', 'Accounts'],
  ['jars', 'JARs'],
  ['budget', 'Budget'],
  ['activity', 'Activity'],
];

const ACTIONS = {
  quick: { label: 'Quick entry', icon: 'flash-outline' as const, path: null },
  income: { label: 'Income', icon: 'add-circle-outline' as const, path: '/new/income' },
  expense: { label: 'Expense', icon: 'remove-circle-outline' as const, path: '/new/expense' },
  transfer: { label: 'Transfer', icon: 'swap-horizontal-outline' as const, path: '/new/transfer' },
  move: { label: 'Transfer between JARs', icon: 'git-compare-outline' as const, path: '/new/allocate' },
  debt: { label: 'Debt payment', icon: 'people-outline' as const, path: '/new/debt-payment' },
};

const ACTION_COLORS = {
  quick: { light: ['#EAF2EE', '#3F6E5C'], dark: ['#24352E', '#B5DCC9'] },
  income: { light: ['#E7F3EA', '#276443'], dark: ['#254A36', '#B4E2C1'] },
  expense: { light: ['#F8E9E7', '#963F36'], dark: ['#542D2B', '#F0B0A8'] },
  transfer: { light: ['#E8F0F8', '#315C85'], dark: ['#293F58', '#B5D2F2'] },
  move: { light: ['#F0EAF8', '#654A8A'], dark: ['#403451', '#D2BFF2'] },
  debt: { light: ['#F8F1DF', '#79591D'], dark: ['#4A3B20', '#F0D28E'] },
};

const ALL_ACTIONS = Object.keys(ACTIONS) as (keyof typeof ACTIONS)[];

// Floating island geometry.
const ISLAND_HEIGHT = 60;
const ISLAND_BOTTOM_GAP = 12;
const ISLAND_PADDING = 8;
const TAB_WIDTH = 58;
const ISLAND_WIDTH = TABS.length * TAB_WIDTH + ISLAND_PADDING * 2;

// The + button sits on the same row as the island, outside of it.
const ACTION_SIZE = 56;
const ACTION_GAP = 8;
// Wide enough that every action label stays on one line.
const MENU_WIDTH = 260;

function TabIcon({ name, color }: { name: string; color: string }) {
  if (name === 'index') {
    return <Ionicons name="home-outline" size={24} color={color} />;
  }
  if (name === 'accounts') {
    return (
      <View style={{ width: 19, height: 15, borderWidth: 1.5, borderColor: color, borderRadius: 3 }}>
        <View style={{ height: 1.5, backgroundColor: color, marginTop: 4 }} />
      </View>
    );
  }
  if (name === 'jars') {
    return (
      <View style={{ alignItems: 'center' }}>
        <View style={{ width: 10, height: 3, borderWidth: 1.5, borderColor: color, borderRadius: 1 }} />
        <View style={{ width: 15, height: 13, borderWidth: 1.5, borderColor: color, borderRadius: 3 }} />
      </View>
    );
  }
  if (name === 'budget') {
    return (
      <View style={{ width: 19, height: 19, borderWidth: 1.5, borderColor: color, borderRadius: 10, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ color, fontSize: 12, fontWeight: '600', lineHeight: 15 }}>₱</Text>
      </View>
    );
  }
  return (
    <View style={{ height: 18, flexDirection: 'row', alignItems: 'flex-end', gap: 2, borderBottomWidth: 1.5, borderColor: color, paddingHorizontal: 2 }}>
      <View style={{ width: 3, height: 6, backgroundColor: color }} />
      <View style={{ width: 3, height: 10, backgroundColor: color }} />
      <View style={{ width: 3, height: 15, backgroundColor: color }} />
    </View>
  );
}

function FloatingTabBar({ state, descriptors, emitter, navigateToTab }: BottomTabBarProps) {
  const c = useC();
  const insets = useSafeAreaInsets();

  return (
    <View
      pointerEvents="box-none"
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: insets.bottom + ISLAND_BOTTOM_GAP,
        alignItems: 'center',
        // Reserve room for the + button so the island stays centred within the row.
        paddingRight: ACTION_SIZE + ACTION_GAP,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          height: ISLAND_HEIGHT,
          paddingHorizontal: ISLAND_PADDING,
          borderRadius: 32,
          backgroundColor: `${c.surface}BF`, // ~75% opacity
          shadowColor: '#000',
          shadowOpacity: 0.18,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 6 },
          elevation: 10,
        }}
      >
        {state.routes.map((route, index) => {
          const focused = state.index === index;
          const { options } = descriptors[route.key];
          const title = options.title ?? route.name;
          const color = focused ? c.accent : c.sub;

          return (
            <Pressable
              key={route.key}
              accessibilityRole="button"
              accessibilityLabel={title}
              accessibilityState={focused ? { selected: true } : {}}
              onPress={() => {
                const event = emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  navigateToTab(route.key);
                }
              }}
              onLongPress={() => {
                emitter.emit({ type: 'tabLongPress', target: route.key });
              }}
              style={({ pressed }) => ({
                width: TAB_WIDTH,
                height: 56,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 4,
                borderRadius: 26,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <View style={{ width: 24, height: 24, alignItems: 'center', justifyContent: 'center' }}>
                <TabIcon name={route.name} color={color} />
              </View>
              <Text style={{ fontSize: 11, fontWeight: '600', lineHeight: 14, color }}>{title}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const c = useC();
  const { mode } = useTheme();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const [menuOpen, setMenuOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);
  const actions = ALL_ACTIONS;

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  return (
    <View style={{ flex: 1 }}>
      <Tabs
        tabBar={(props) => <FloatingTabBar {...props} />}
        screenOptions={{
          headerStyle: { backgroundColor: c.surface },
          headerTintColor: c.text,
          headerRight: () => (
            <Pressable
              onPress={() => router.push('/settings')}
              accessibilityRole="button"
              accessibilityLabel="Settings"
              hitSlop={8}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: 4 }}
            >
              <Ionicons name="settings-outline" size={22} color={c.text} />
            </Pressable>
          ),
        }}
      >
        {TABS.map(([name, title]) => (
          <Tabs.Screen
            key={name}
            name={name}
            options={{ title }}
          />
        ))}
      </Tabs>
      <>
        {menuOpen && (
          <Pressable
            onPress={() => setMenuOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Close transaction menu"
            style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, backgroundColor: 'rgba(0,0,0,0.14)' }}
          />
        )}
        {/* Same row and bottom line as the island; the island is not wrapped by this. */}
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: insets.bottom + ISLAND_BOTTOM_GAP,
            height: ISLAND_HEIGHT,
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <View pointerEvents="none" style={{ width: ISLAND_WIDTH, height: ISLAND_HEIGHT }} />
          <View style={{ width: ACTION_SIZE, height: ACTION_SIZE, marginLeft: ACTION_GAP }}>
            {menuOpen && (
              <View
                style={{
                  position: 'absolute',
                  right: 0,
                  bottom: ACTION_SIZE + 12,
                  width: MENU_WIDTH,
                  alignItems: 'flex-end',
                  gap: 10,
                }}
              >
                {actions.map((key) => {
                  const action = ACTIONS[key];
                  const [backgroundColor, foregroundColor] = ACTION_COLORS[key][mode];
                  return (
                    <Pressable
                      key={key}
                      onPress={() => {
                        setMenuOpen(false);
                        if (action.path) router.push(action.path);
                        else setQuickOpen(true);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`Record ${action.label.toLowerCase()}`}
                      style={({ pressed }) => ({
                        height: 48,
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 10,
                        paddingHorizontal: 16,
                        borderRadius: 24,
                        backgroundColor,
                        opacity: pressed ? 0.75 : 1,
                        elevation: 4,
                      })}
                    >
                      <Text numberOfLines={1} style={{ color: foregroundColor, fontSize: 15, fontWeight: '600' }}>{action.label}</Text>
                      <Ionicons name={action.icon} size={21} color={foregroundColor} />
                    </Pressable>
                  );
                })}
              </View>
            )}
            <Pressable
              onPress={() => setMenuOpen((open) => !open)}
              accessibilityRole="button"
              accessibilityLabel={menuOpen ? 'Close transaction menu' : 'Record a transaction'}
              accessibilityState={{ expanded: menuOpen }}
              style={({ pressed }) => ({
                width: ACTION_SIZE,
                height: ACTION_SIZE,
                borderRadius: 28,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: c.accent,
                opacity: pressed ? 0.8 : 1,
                elevation: 6,
              })}
            >
              <Ionicons name={menuOpen ? 'close' : 'add'} size={30} color={c.onAccent} />
            </Pressable>
          </View>
        </View>
        <QuickEntrySheet visible={quickOpen} onClose={() => setQuickOpen(false)} />
        <UndoBar />
      </>
    </View>
  );
}
