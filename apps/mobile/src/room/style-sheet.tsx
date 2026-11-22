// 꾸미기 상태의 「벽지·바닥」 버튼이 여는 방 꾸미기 창. 작은 방 미리보기와 보유 별, 벽지·무늬·바닥·러그·커튼 나누기와 아이템을 두고,
// 고르면 미리보기와 뒤의 내 방에 바로 보인다(사지 않은 아이템도 입혀 볼 수 있다). 사지 않은 아이템을 고르면 아래에 별로 사는 단추가 뜬다.
// 나누기마다 아이템 수가 달라도 창 높이는 같다. 닫으면 내 방 화면이 산 것만 저장한다
import {
  ROOM_CORE_W,
  roomStylePrice,
  spark,
  ROOM_CURTAINS,
  ROOM_FLOORS,
  ROOM_MIN_H,
  ROOM_PATTERNS,
  ROOM_RUGS,
  ROOM_WALLS,
  roomBackground,
  roomLayout,
  wallSwatch,
  type RoomStyle,
} from '@starlit-days/pixel-art';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useFrameDimensions } from '../ui/frame';
import { PixelArt, fitCell } from '../ui/pixel-art';
import { SegmentedTabs } from '../ui/segmented-tabs';
import { Sheet } from '../ui/sheet';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';
import { balanceLabel } from './star-count';

type Part = keyof RoomStyle;

const PARTS: { key: Part; label: string }[] = [
  { key: 'wall', label: '벽지' },
  { key: 'pattern', label: '무늬' },
  { key: 'floor', label: '바닥' },
  { key: 'rug', label: '러그' },
  { key: 'curtain', label: '커튼' },
];

// 나누기마다 아이템: 이름과 아이템 색(무늬는 지금 벽 색에 무늬를 그린 조각)
const TABLES = {
  wall: ROOM_WALLS,
  pattern: ROOM_PATTERNS,
  floor: ROOM_FLOORS,
  rug: ROOM_RUGS,
  curtain: ROOM_CURTAINS,
} as const;

// 색 아이템(무늬 빼고): 그 아이템의 바탕색
const swatchColor = (part: Exclude<Part, 'pattern'>, key: string) =>
  (TABLES[part] as Record<string, { base: string }>)[key].base;

const PREVIEW_LAYOUT = roomLayout(ROOM_CORE_W, ROOM_MIN_H, 0);
const SWATCH = 52;
// 무늬 아이템은 14칸 × 3dp(아이템 안쪽 42dp)로 칸이 기기 화소에 맞게 그린다
const PATTERN_CELLS = 14;

const STAR = spark(5);
// 아이템 두 줄(가장 많은 나누기가 6개)과 아래 사기 칸의 높이. 나누기를 바꿔도 창 높이가 그대로다
const SWATCHES_H = 2 * (SWATCH + 6 + 18) + 12;
const BUY_H = 64;

type Props = {
  visible: boolean;
  style: RoomStyle;
  // 보유 별(마이너스일 수 있다)과 산 아이템(기본 아이템은 늘 가진 것으로 본다)
  balance: number;
  owns: (part: Part, name: string) => boolean;
  buying: boolean;
  error: string | null;
  onChange: (style: RoomStyle) => void;
  onBuy: (part: Part, name: string) => void;
  onClose: () => void;
};

export function RoomStyleSheet({
  visible,
  style,
  balance,
  owns,
  buying,
  error,
  onChange,
  onBuy,
  onClose,
}: Props) {
  const [part, setPart] = useState<Part>('wall');
  const { width } = useFrameDimensions();
  // 미리보기 자리 높이. 창은 높이가 정해져 있고 나누기·아이템·구매 자리를 뺀 나머지가 미리보기 자리라, 잰 뒤에 그린다
  const [area, setArea] = useState<number | null>(null);
  // 넓은 웹 화면에서도 창(최대 480)에 맞추고 미리보기는 폭의 절반쯤으로, 자리 높이를 넘지 않게 둔다
  const cell =
    area === null
      ? null
      : Math.min(
          fitCell(Math.min(width, 480) * 0.5, ROOM_CORE_W, 2),
          fitCell(area, ROOM_MIN_H, 2),
        );
  const preview = useMemo(
    () => roomBackground(PREVIEW_LAYOUT, 0, [], style),
    [style],
  );
  const options = Object.entries(TABLES[part]) as [string, { name: string }][];
  // 지금 나누기에서 고른 아이템이 사지 않은 것이면 그 값
  const picked = style[part];
  const pickedPrice = roomStylePrice(part, picked) ?? 0;
  const locked = !owns(part, picked) && pickedPrice > 0;
  const pickedName = (TABLES[part] as Record<string, { name: string }>)[picked]
    ?.name;
  const partLabel = PARTS.find((p) => p.key === part)?.label;

  // 사지 않은 아이템을 고르면 그 이름·값과 구매하기를 창 아래(스크롤 밖)에 늘 보이게 둔다. 자리는 늘 비워 두어 고를 때 창이 흔들리지 않는다
  const buyArea = (
    <View style={local.buy}>
      {locked ? (
        <>
          <View style={local.buyInfo}>
            <Text style={local.buyName}>{`${pickedName} ${partLabel}`}</Text>
            {balance >= pickedPrice ? (
              <View style={local.buyPrice}>
                <PixelArt grid={STAR} cell={2} />
                <Text style={local.buyPriceText}>{pickedPrice}</Text>
              </View>
            ) : (
              <Text style={local.short}>
                {`별이 ${pickedPrice - balance}개 모자라요`}
              </Text>
            )}
          </View>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${pickedName} 별 ${pickedPrice}개로 구매하기`}
            aria-disabled={buying || balance < pickedPrice}
            disabled={buying || balance < pickedPrice}
            onPress={() => onBuy(part, picked)}
            style={({ pressed }) => [
              styles.smallButton,
              local.buyButton,
              (buying || balance < pickedPrice) && styles.disabled,
              pressed && styles.smallPressed,
            ]}
          >
            <Text style={[styles.smallButtonText, local.buyButtonText]}>
              구매하기
            </Text>
          </Pressable>
        </>
      ) : (
        error && <Text style={local.hint}>{error}</Text>
      )}
    </View>
  );

  return (
    <Sheet
      visible={visible}
      title="벽지·바닥 꾸미기"
      onClose={onClose}
      footer={buyArea}
      fill
    >
      <View
        style={local.previewArea}
        onLayout={({ nativeEvent: { layout } }) => setArea(layout.height)}
      >
        {cell !== null && (
          <View style={local.preview} aria-hidden>
            <PixelArt grid={preview} cell={cell} />
          </View>
        )}
      </View>
      <View
        style={local.balance}
        accessible
        accessibilityLabel={balanceLabel(balance)}
      >
        <Text style={local.balanceLabel}>보유 별</Text>
        <PixelArt grid={STAR} cell={3} />
        <Text style={local.balanceText}>{balance}</Text>
      </View>
      <SegmentedTabs tabs={PARTS} selected={part} onSelect={setPart} />
      <View
        style={local.swatches}
        accessibilityRole="radiogroup"
        accessibilityLabel={PARTS.find((p) => p.key === part)?.label}
      >
        {options.map(([key, option]) => {
          const selected = style[part] === key;
          const price = roomStylePrice(part, key) ?? 0;
          const owned = owns(part, key) || price === 0;
          return (
            <Pressable
              key={key}
              accessibilityRole="radio"
              accessibilityLabel={
                owned ? option.name : `${option.name}, 별 ${price}개`
              }
              aria-checked={selected}
              onPress={() => onChange({ ...style, [part]: key })}
              style={local.option}
            >
              <View style={[local.swatch, selected && local.selected]}>
                {part === 'pattern' ? (
                  <PixelArt
                    grid={wallSwatch(
                      {
                        wall: style.wall,
                        pattern: key as RoomStyle['pattern'],
                      },
                      PATTERN_CELLS,
                      PATTERN_CELLS,
                    )}
                    cell={3}
                  />
                ) : (
                  <View
                    style={[
                      local.color,
                      { backgroundColor: swatchColor(part, key) },
                    ]}
                  />
                )}
                {!owned && (
                  <View style={local.price}>
                    <PixelArt grid={STAR} cell={2} />
                    <Text style={local.priceText}>{price}</Text>
                  </View>
                )}
              </View>
              <Text style={[local.name, selected && local.nameOn]}>
                {option.name}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </Sheet>
  );
}

const local = StyleSheet.create({
  previewArea: {
    flex: 1,
    minHeight: 80,
    justifyContent: 'center',
  },
  preview: {
    alignSelf: 'center',
    borderRadius: 12,
    overflow: 'hidden',
  },
  // 아이템을 살지 정할 때 보는 수라 숫자를 크게 둔다
  balance: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  balanceLabel: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.muted,
  },
  balanceText: {
    fontFamily: fonts.body,
    fontSize: 17,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.cream,
  },
  swatches: {
    minHeight: SWATCHES_H,
    alignContent: 'flex-start',
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'center',
  },
  option: {
    width: SWATCH + 12,
    alignItems: 'center',
    gap: 6,
  },
  // 고르지 않은 아이템도 같은 굵기의 투명 테두리를 둬서 고를 때 크기가 바뀌지 않게 한다
  swatch: {
    width: SWATCH,
    height: SWATCH,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: 3,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  selected: {
    borderColor: colors.cream,
  },
  color: {
    width: PATTERN_CELLS * 3,
    height: PATTERN_CELLS * 3,
    borderRadius: 10,
  },
  name: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
    textAlign: 'center',
  },
  nameOn: {
    color: colors.cream,
    fontWeight: '700',
  },
  // 사지 않은 아이템 오른쪽 아래의 값
  price: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 4,
    borderRadius: 6,
    backgroundColor: colors.ink,
  },
  priceText: {
    fontFamily: fonts.pixelSmall,
    fontSize: 12,
    lineHeight: 16,
    color: colors.accent,
  },
  buy: {
    height: BUY_H,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  // 고른 아이템의 이름(굵게)과 그 아래 값 또는 모자란 별
  buyInfo: {
    flex: 1,
    gap: 2,
  },
  buyName: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.text,
  },
  buyPrice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  buyPriceText: {
    fontFamily: fonts.body,
    fontSize: 15,
    fontWeight: '700',
    color: colors.accent,
  },
  short: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.danger,
  },
  buyButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.accent,
    borderBottomColor: colors.accentShadow,
  },
  buyButtonText: {
    color: colors.onAccent,
  },
  hint: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 19,
    color: colors.muted,
    textAlign: 'center',
  },
});
