import { router } from 'expo-router';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { accounts, cards, debtTotals } from '../../src/db';
import { ACCOUNT_COLORS, AccountColor, DEFAULT_ACCOUNT_COLOR, isAccountColor } from '../../src/account-colors';
import { useQuery } from '../../src/store';
import { Empty, Money, Screen, Txt, useC, usePrivacy } from '../../src/ui';

const GAP = 12;
const SCREEN_PADDING = 16;
const TILE_HEIGHT = 96;

type TileProps = {
  color: AccountColor;
  kind: 'account' | 'card';
  name: string;
  amount: string;
  amountLabel: string;
  badge?: string;
  width: number;
  onPress?: () => void;
  accessibilityLabel: string;
};

// A colored, card-shaped tile. Two sit side by side in the grid.
function Tile({ color, kind, name, amount, amountLabel, badge, width, onPress, accessibilityLabel }: TileProps) {
  const palette = ACCOUNT_COLORS[isAccountColor(color) ? color : DEFAULT_ACCOUNT_COLOR];
  const c = useC();
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !onPress }}
      style={({ pressed }) => ({ width, marginBottom: GAP, opacity: pressed && onPress ? 0.85 : 1 })}
    >
      <View
        style={{
          height: TILE_HEIGHT,
          borderRadius: 16,
          padding: 12,
          paddingLeft: 16,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.div,
          overflow: 'hidden',
          justifyContent: 'space-between',
        }}
      >
        {/* Thin color stripe on the left carries the bank's color without filling the tile. */}
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 4, backgroundColor: palette.bg }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {kind === 'card' ? (
            <View style={{ width: 30, height: 22, borderRadius: 6, backgroundColor: palette.bg }} />
          ) : (
            <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: palette.bg, alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="wallet-outline" size={14} color="#1F2937" />
            </View>
          )}
          {badge && (
            <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: c.bg }}>
              <Text style={{ color: c.sub, fontSize: 12, fontWeight: '600' }}>{badge}</Text>
            </View>
          )}
        </View>

        <View>
          <Text numberOfLines={1} style={{ color: c.sub, fontSize: 12, fontWeight: '500' }}>{name}</Text>
          <Text numberOfLines={1} style={{ color: c.text, fontSize: 17, fontWeight: '700', fontVariant: ['tabular-nums'], marginTop: 0 }}>{amount}</Text>
          <Text numberOfLines={1} style={{ color: c.sub, fontSize: 10, marginTop: 0 }}>{amountLabel}</Text>
        </View>
      </View>
    </Pressable>
  );
}

function SectionHeader({ title, count, action }: { title: string; count: number; action?: { label: string; onPress: () => void } }) {
  const c = useC();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', marginTop: 4, marginBottom: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Txt bold style={{ fontSize: 17 }}>{title}</Txt>
        <Txt sub style={{ fontSize: 13 }}>{count}</Txt>
      </View>
      {action && (
        <Pressable onPress={action.onPress} accessibilityRole="button" accessibilityLabel={action.label} hitSlop={8}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 2 }}>
          <Text style={{ color: c.accent, fontSize: 14, fontWeight: '600' }}>{action.label}</Text>
          <Ionicons name="chevron-forward" size={14} color={c.accent} />
        </Pressable>
      )}
    </View>
  );
}

function Stat({ label, value, tone }: { label: string; value: number; tone: 'pos' | 'neg' }) {
  const c = useC();
  return (
    <View style={{ flex: 1, backgroundColor: c.bg, borderRadius: 14, padding: 12 }}>
      <Txt sub style={{ fontSize: 12 }}>{label}</Txt>
      <Money value={value} tone={tone} />
    </View>
  );
}

export default function Accounts() {
  const list = useQuery(() => accounts());
  const cardList = useQuery(() => cards());
  const debt = useQuery(() => debtTotals());
  const { formatAmount } = usePrivacy();
  const c = useC();
  const { width: screenWidth } = useWindowDimensions();
  const tileWidth = (screenWidth - SCREEN_PADDING * 2 - GAP) / 2;

  const accountsTotal = list.reduce((sum, a) => sum + a.balance, 0);
  const assets = accountsTotal + debt.owed_to_you;
  const liabilities = cardList.reduce((sum, card) => sum + card.unpaid, 0) + debt.you_owe;
  const netWorth = assets - liabilities;

  return (
    <Screen>
      <View style={{ backgroundColor: c.surface, borderRadius: 22, padding: 18, marginTop: 8, marginBottom: 22 }}>
        <Txt sub style={{ fontSize: 13 }}>Net worth</Txt>
        <Money value={netWorth} big />
        <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
          <Stat label="Assets" value={assets} tone="pos" />
          <Stat label="Liabilities" value={liabilities} tone="neg" />
        </View>
      </View>

      <SectionHeader
        title="Accounts"
        count={list.length}
        action={{ label: 'Manage', onPress: () => router.push('/manage-accounts') }}
      />
      {list.length === 0 ? (
        <Empty text="No accounts yet. Add one from Settings." />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          {list.map((a) => (
            <Tile
              key={a.id}
              kind="account"
              color={a.color}
              name={a.name}
              amount={formatAmount(a.balance)}
              amountLabel="Balance"
              width={tileWidth}
              onPress={() => router.push(`/account/${a.id}`)}
              accessibilityLabel={`View details for ${a.name}`}
            />
          ))}
        </View>
      )}

      <View style={{ height: 8 }} />
      <SectionHeader
        title="Credit cards"
        count={cardList.length}
        action={{ label: 'Manage', onPress: () => router.push('/manage-accounts') }}
      />
      {cardList.length === 0 ? (
        <Empty text="No credit cards yet. Add one from Settings." />
      ) : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' }}>
          {cardList.map((card) => {
            const owing = card.unpaid > 0;
            return (
              <Tile
                key={card.id}
                kind="card"
                color={card.color}
                name={card.name}
                badge={`Due ${card.due_day}`}
                amount={owing ? formatAmount(-card.unpaid) : 'All paid'}
                amountLabel={owing ? 'Owed · tap to pay' : 'Nothing owed'}
                width={tileWidth}
                onPress={owing ? () => router.push(`/new/pay-card?card=${card.id}`) : undefined}
                accessibilityLabel={`${card.name}, due day ${card.due_day}${owing ? ', tap to pay' : ', nothing owed'}`}
              />
            );
          })}
        </View>
      )}
    </Screen>
  );
}
