import { router } from 'expo-router';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { accounts, cards, debtTotals } from '../../src/db';
import { ACCOUNT_COLORS, AccountColor, DEFAULT_ACCOUNT_COLOR, isAccountColor } from '../../src/account-colors';
import { useQuery } from '../../src/store';
import { Empty, Money, Screen, Txt, useC, usePrivacy } from '../../src/ui';

const GAP = 12;
const SCREEN_PADDING = 16;
const TILE_HEIGHT = 156;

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
          borderRadius: 22,
          padding: 16,
          backgroundColor: palette.bg,
          overflow: 'hidden',
          justifyContent: 'space-between',
        }}
      >
        {/* Soft shapes give the tile depth without a gradient. */}
        <View pointerEvents="none" style={{ position: 'absolute', top: -44, right: -44, width: 130, height: 130, borderRadius: 65, backgroundColor: 'rgba(255,255,255,0.12)' }} />
        <View pointerEvents="none" style={{ position: 'absolute', bottom: -52, left: -34, width: 112, height: 112, borderRadius: 56, backgroundColor: 'rgba(255,255,255,0.07)' }} />

        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          {kind === 'card' ? (
            <View style={{ width: 30, height: 22, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.4)' }} />
          ) : (
            <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
              <Ionicons name="wallet-outline" size={18} color={palette.fg} />
            </View>
          )}
          {badge && (
            <View style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.2)' }}>
              <Text style={{ color: palette.fg, fontSize: 12, fontWeight: '600' }}>{badge}</Text>
            </View>
          )}
        </View>

        <View>
          <Text numberOfLines={1} style={{ color: palette.fg, opacity: 0.85, fontSize: 13, fontWeight: '500' }}>{name}</Text>
          <Text numberOfLines={1} style={{ color: palette.fg, fontSize: 20, fontWeight: '700', fontVariant: ['tabular-nums'], marginTop: 2 }}>{amount}</Text>
          <Text numberOfLines={1} style={{ color: palette.fg, opacity: 0.7, fontSize: 11, marginTop: 2 }}>{amountLabel}</Text>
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
