// 나·펫 꾸미기 화면. 가입 직후(모습 없음)의 「캐릭터 만들기」와 홈의 「캐릭터 꾸미기」가 같이 쓴다. 위에 미리보기를 고정하고 몸·머리·상의·하의·신발·펫 탭으로 나눈다.
// 꾸미기에서는 「펫」 탭의 「이름 바꾸기」로 펫마다 이름도 바꾼다(이름 창에서 바로 저장한다. 처음 만들 때는 「내 방」에서 펫이 묻는다)
import {
  BOTTOM_COLORS,
  BOTTOM_NAMES,
  COLORS,
  DEFAULT_AVATARS,
  HAIR_NAMES,
  PET_KINDS,
  SEX_NAMES,
  SHOES_NAMES,
  SKINS,
  TOP_NAMES,
  WARDROBE,
  avatarPerson,
  avatarWithPet,
  blank,
  pet,
  place,
  withSex,
  type Avatar,
  type Grid,
  type PetKind,
  type Sex,
  type ShoesName,
} from '@starlit-days/pixel-art';
import { router } from 'expo-router';
import { type ReactNode, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isUnauthenticated } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { petName } from '../pet/lines';
import { PetNameSheet } from '../pet/name-sheet';
import { PixelArt } from '../ui/pixel-art';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';

const TABS = [
  { key: 'body', label: '몸' },
  { key: 'hair', label: '머리' },
  { key: 'top', label: '상의' },
  { key: 'bottom', label: '하의' },
  { key: 'shoes', label: '신발' },
  { key: 'pet', label: '펫' },
] as const;
type Tab = (typeof TABS)[number]['key'];

const TABS_PADDING = 4;

const SEXES: Sex[] = ['m', 'f'];
const SHOES = Object.keys(SHOES_NAMES) as ShoesName[];
// 신발은 전신 썸네일에서 너무 작아서 무릎 아래만 잘라 크게 보인다
const feet = (grid: Grid) => grid.slice(21).map((row) => row.slice(5, 19));
const PETS = Object.keys(PET_KINDS) as PetKind[];
// 펫 썸네일은 가장 키 큰 펫 높이의 빈 그림 바닥에 놓아, 키가 달라도 같은 바닥에 서고 이름 줄이 맞게 한다
const PET_ROWS = Math.max(...PETS.map((kind) => pet(kind).length));
const PET_THUMBS = Object.fromEntries(
  PETS.map((kind) => {
    const grid = pet(kind);
    const thumb = blank(grid[0].length, PET_ROWS);
    place(thumb, grid, 0, PET_ROWS - grid.length);
    return [kind, thumb];
  }),
) as Record<PetKind, Grid>;

export default function AvatarScreen() {
  const { status, me, saveAvatar, savePetName } = useAuth();
  // 가입 직후인지는 처음 열 때 정한다(저장하면 status가 signed-in으로 바뀐다)
  const [firstTime] = useState(() => status === 'needs-avatar');
  // 처음 고를 때는 두 몸의 기본 모습 중 하나를 골라 둔다
  const [avatar, setAvatar] = useState<Avatar>(
    () => me?.avatar ?? DEFAULT_AVATARS[Math.random() < 0.5 ? 'm' : 'f'],
  );
  // 「이름 바꾸기」로 연 이름 창과 그 저장
  const [naming, setNaming] = useState(false);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('body');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const insets = useSafeAreaInsets();
  const window = useWindowDimensions();
  // 키가 작은 화면에서는 고르는 칸이 보이게 미리보기를 줄인다
  const previewCell = window.height < 760 ? 4 : 6;
  // 썸네일 줄의 폭. 처음에는 화면 폭에서 좌우 여백을 빼 어림하고, 그린 뒤 실제 폭(웹은 스크롤 막대를 뺀 폭)으로 고친다
  const [rowWidth, setRowWidth] = useState(window.width - 48);
  const thumbWidth = fitThumbWidth(rowWidth);
  // 고른 탭 뒤의 노란 표시. 값은 탭 순번이고, 탭을 바꾸면 그 자리로 미끄러진다
  const [tabsWidth, setTabsWidth] = useState(window.width - 48);
  const tabWidth = (tabsWidth - 2 * TABS_PADDING) / TABS.length;
  const [indicator] = useState(() => new Animated.Value(0));
  const panel = useRef<ScrollViewInstance>(null);

  function choose<K extends keyof Avatar>(key: K, value: Avatar[K]) {
    setAvatar((current) => ({ ...current, [key]: value }));
  }

  function selectTab(next: Tab) {
    const index = TABS.findIndex(({ key }) => key === next);
    setTab(next);
    // 앞 탭에서 내려 둔 자리가 아니라 새 탭의 처음부터 보이게 한다
    panel.current?.scrollTo({ y: 0, animated: false });
    // 기기에서 동작 줄이기를 켰으면 미끄러지지 않고 바로 옮긴다
    AccessibilityInfo.isReduceMotionEnabled().then(
      (reduce) => {
        if (reduce) {
          indicator.setValue(index);
          return;
        }
        Animated.timing(indicator, {
          toValue: index,
          duration: 200,
          easing: Easing.out(Easing.cubic),
          // 200ms 이동이라 JS로 충분하다
          useNativeDriver: false,
        }).start();
      },
      () => indicator.setValue(index),
    );
  }

  // 지금 고른 펫의 이름을 바로 저장한다. name이 null이면 기본 이름으로 돌린다
  async function renamePet(name: string | null) {
    setNameBusy(true);
    setNameError(null);
    try {
      await savePetName(avatar.pet, name);
      setNaming(false);
    } catch (caught) {
      if (!isUnauthenticated(caught)) setNameError(errorMessage(caught));
    } finally {
      setNameBusy(false);
    }
  }

  async function onSave() {
    setBusy(true);
    setError(null);
    try {
      await saveAvatar(avatar);
      // 처음 고르면 다음 단계인 하루가 바뀌는 시각 화면으로 바꿔 연다
      if (firstTime) router.replace('/day-start');
      else router.back();
    } catch (caught) {
      // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
      if (!isUnauthenticated(caught)) setError(errorMessage(caught));
      setBusy(false);
    }
  }

  return (
    <View
      style={[
        local.screen,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 16 },
      ]}
    >
      <Text style={styles.title} accessibilityRole="header">
        {firstTime ? '캐릭터 만들기' : '캐릭터 꾸미기'}
      </Text>
      <View
        style={styles.artBox}
        accessible
        accessibilityRole="image"
        accessibilityLabel="내 캐릭터 미리보기"
      >
        <PixelArt grid={avatarWithPet(avatar)} cell={previewCell} />
      </View>
      <View
        style={local.tabs}
        accessibilityRole="tablist"
        onLayout={(event) => setTabsWidth(event.nativeEvent.layout.width)}
      >
        <Animated.View
          style={[
            local.tabIndicator,
            {
              width: tabWidth,
              transform: [
                {
                  translateX: indicator.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, tabWidth],
                  }),
                },
              ],
            },
          ]}
        />
        {TABS.map(({ key, label }) => (
          <Pressable
            key={key}
            accessibilityRole="tab"
            aria-selected={tab === key}
            onPress={() => selectTab(key)}
            style={local.tab}
          >
            <Text style={[local.tabText, tab === key && local.tabTextSelected]}>
              {label}
            </Text>
          </Pressable>
        ))}
      </View>
      <ScrollView ref={panel} style={local.panel}>
        <View
          style={local.panelContent}
          onLayout={(event) => setRowWidth(event.nativeEvent.layout.width)}
        >
          {tab === 'body' && (
            <>
              <Options title="몸">
                {SEXES.map((sex) => (
                  <Thumb
                    width={thumbWidth}
                    key={sex}
                    label={SEX_NAMES[sex]}
                    grid={avatarPerson(withSex(avatar, sex))}
                    selected={avatar.sex === sex}
                    onPress={() =>
                      setAvatar((current) => withSex(current, sex))
                    }
                  />
                ))}
              </Options>
              <Swatches
                title="피부색"
                table={SKINS}
                colorOf={(skin) => SKINS[skin].pal.s}
                value={avatar.skin}
                onChange={(skin) => choose('skin', skin)}
              />
            </>
          )}
          {tab === 'hair' && (
            <>
              <Options title="머리 모양">
                {WARDROBE[avatar.sex].hair.map((hair) => (
                  <Thumb
                    width={thumbWidth}
                    key={hair}
                    label={HAIR_NAMES[hair]}
                    grid={avatarPerson({ ...avatar, hair })}
                    selected={avatar.hair === hair}
                    onPress={() => choose('hair', hair)}
                  />
                ))}
              </Options>
              <Swatches
                title="머리색"
                table={COLORS}
                colorOf={(color) => COLORS[color].base}
                value={avatar.hairColor}
                onChange={(color) => choose('hairColor', color)}
              />
            </>
          )}
          {tab === 'top' && (
            <>
              <Options title="상의">
                {WARDROBE[avatar.sex].top.map((top) => (
                  <Thumb
                    width={thumbWidth}
                    key={top}
                    label={TOP_NAMES[top]}
                    grid={avatarPerson({ ...avatar, top })}
                    selected={avatar.top === top}
                    onPress={() => choose('top', top)}
                  />
                ))}
              </Options>
              <Swatches
                title="상의 색"
                table={COLORS}
                colorOf={(color) => COLORS[color].base}
                value={avatar.topColor}
                onChange={(color) => choose('topColor', color)}
              />
            </>
          )}
          {tab === 'bottom' && (
            <>
              <Options title="하의">
                {WARDROBE[avatar.sex].bottom.map((bottom) => (
                  <Thumb
                    width={thumbWidth}
                    key={bottom}
                    label={BOTTOM_NAMES[bottom]}
                    grid={avatarPerson({ ...avatar, bottom })}
                    selected={avatar.bottom === bottom}
                    onPress={() => choose('bottom', bottom)}
                  />
                ))}
              </Options>
              <Swatches
                title="하의 색"
                table={BOTTOM_COLORS}
                colorOf={(color) => BOTTOM_COLORS[color].base}
                value={avatar.bottomColor}
                onChange={(color) => choose('bottomColor', color)}
              />
            </>
          )}
          {tab === 'shoes' && (
            <>
              <Options title="신발">
                {SHOES.map((shoes) => (
                  <Thumb
                    width={thumbWidth}
                    key={shoes}
                    label={SHOES_NAMES[shoes]}
                    grid={feet(avatarPerson({ ...avatar, shoes }))}
                    cell={4}
                    selected={avatar.shoes === shoes}
                    onPress={() => choose('shoes', shoes)}
                  />
                ))}
              </Options>
              <Swatches
                title="신발 색"
                table={COLORS}
                colorOf={(color) => COLORS[color].base}
                value={avatar.shoesColor}
                onChange={(color) => choose('shoesColor', color)}
              />
            </>
          )}
          {tab === 'pet' && (
            <>
              <Options title="펫">
                {PETS.map((kind) => (
                  <Thumb
                    width={thumbWidth}
                    key={kind}
                    label={petName(kind, me?.petNames)}
                    grid={PET_THUMBS[kind]}
                    cell={3}
                    selected={avatar.pet === kind}
                    onPress={() => choose('pet', kind)}
                  />
                ))}
              </Options>
              {!firstTime && (
                <View style={local.group}>
                  <Text style={local.groupTitle}>이름</Text>
                  <View style={local.nameRow}>
                    <Text style={local.name}>
                      {petName(avatar.pet, me?.petNames)}
                    </Text>
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        setNameError(null);
                        setNaming(true);
                      }}
                      style={styles.smallButton}
                    >
                      <Text style={styles.smallButtonText}>이름 바꾸기</Text>
                    </Pressable>
                  </View>
                </View>
              )}
            </>
          )}
        </View>
      </ScrollView>
      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
      <Pressable
        accessibilityRole="button"
        aria-disabled={busy}
        disabled={busy}
        onPress={onSave}
        style={[styles.button, busy && styles.disabled]}
      >
        <Text style={styles.buttonText}>
          {firstTime ? '이대로 시작하기' : '저장하기'}
        </Text>
      </Pressable>
      {!firstTime && (
        <Pressable
          accessibilityRole="button"
          disabled={busy}
          onPress={() => router.back()}
          style={styles.quietButton}
        >
          <Text style={styles.quietButtonText}>취소</Text>
        </Pressable>
      )}
      <PetNameSheet
        kind={naming ? avatar.pet : null}
        mode="rename"
        current={me?.petNames[avatar.pet]}
        busy={nameBusy}
        error={nameError}
        onAnswer={renamePet}
        onClose={() => setNaming(false)}
      />
    </View>
  );
}

// 하나만 고르는 줄. 화면 읽기 프로그램에는 제목이 묶음 이름이 된다
function Options({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View style={local.group}>
      <Text style={local.groupTitle}>{title}</Text>
      <View
        style={local.options}
        accessibilityRole="radiogroup"
        accessibilityLabel={title}
      >
        {children}
      </View>
    </View>
  );
}

const THUMB_MIN_WIDTH = 72;
const OPTION_GAP = 8;

// 줄에 들어가는 만큼 썸네일을 놓고 남는 폭을 칸마다 똑같이 나눠, 줄 양 끝을 위의 미리보기·탭과 맞춘다.
// 소수점 둘째 자리 아래를 버려 칸 폭의 합이 줄 폭을 넘어 마지막 칸이 다음 줄로 밀리지 않게 한다
function fitThumbWidth(rowWidth: number): number {
  const columns = Math.max(
    1,
    Math.floor((rowWidth + OPTION_GAP) / (THUMB_MIN_WIDTH + OPTION_GAP)),
  );
  const width = (rowWidth - OPTION_GAP * (columns - 1)) / columns;
  return Math.floor(width * 100) / 100;
}

function Thumb({
  label,
  grid,
  cell = 2,
  width,
  selected,
  onPress,
}: {
  label: string;
  grid: Grid;
  cell?: number;
  width: number;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityLabel={label}
      aria-checked={selected}
      onPress={onPress}
      style={[local.thumb, { width }, selected && local.selected]}
    >
      {/* 이름은 어두운 칸 위에 두고 그림 뒤에만 밝은 상자를 깐다(밝은 상자 위 흰 글자는 대비가 모자라다) */}
      <View style={local.thumbArt}>
        <PixelArt grid={grid} cell={cell} />
      </View>
      {/* 낱말마다 따로 놓아 「삐죽 짧은 머/리」처럼 낱말 중간에서 줄이 바뀌지 않게 한다.
          React Native에는 세 플랫폼에서 같이 듣는 한글 낱말 단위 줄바꿈 설정이 없다 */}
      <View style={local.thumbLabel}>
        {label.split(' ').map((word, index) => (
          <Text key={index} style={local.thumbWord}>
            {word}
          </Text>
        ))}
      </View>
    </Pressable>
  );
}

// 견본마다 colorOf가 주는 색으로 동그라미를 칠한다
function Swatches<K extends string>({
  title,
  table,
  colorOf,
  value,
  onChange,
}: {
  title: string;
  table: Record<K, { name: string }>;
  colorOf: (key: K) => string;
  value: K;
  onChange: (key: K) => void;
}) {
  return (
    <Options title={title}>
      {(Object.keys(table) as K[]).map((key) => (
        <Pressable
          key={key}
          accessibilityRole="radio"
          accessibilityLabel={table[key].name}
          aria-checked={key === value}
          onPress={() => onChange(key)}
          style={[local.swatch, key === value && local.selected]}
        >
          <View
            style={[local.swatchColor, { backgroundColor: colorOf(key) }]}
          />
        </Pressable>
      ))}
    </Options>
  );
}

const local = StyleSheet.create({
  screen: {
    flex: 1,
    gap: 12,
    paddingHorizontal: 24,
    backgroundColor: colors.background,
  },
  tabs: {
    flexDirection: 'row',
    padding: TABS_PADDING,
    borderRadius: 999,
    backgroundColor: colors.surface,
  },
  tabIndicator: {
    position: 'absolute',
    top: TABS_PADDING,
    bottom: TABS_PADDING,
    left: TABS_PADDING,
    borderRadius: 999,
    backgroundColor: colors.accent,
  },
  tab: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  tabText: {
    fontFamily: fonts.body,
    fontSize: 15,
    fontWeight: '700',
    color: colors.muted,
  },
  tabTextSelected: {
    color: colors.onAccent,
  },
  panel: {
    flex: 1,
  },
  panelContent: {
    gap: 20,
    paddingVertical: 4,
  },
  group: {
    gap: 8,
  },
  groupTitle: {
    fontFamily: fonts.body,
    fontSize: 15,
    fontWeight: '700',
    color: colors.text,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  name: {
    flexShrink: 1,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: OPTION_GAP,
  },
  // 고르지 않은 칸도 같은 굵기의 투명 테두리를 둬서 고를 때 크기가 바뀌지 않게 한다
  thumb: {
    alignItems: 'center',
    gap: 4,
    paddingVertical: 8,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: 'transparent',
    backgroundColor: colors.surface,
  },
  thumbArt: {
    alignSelf: 'stretch',
    alignItems: 'center',
    paddingVertical: 6,
    borderRadius: 10,
    backgroundColor: colors.artBackdrop,
  },
  // 낱말 사이는 띄어쓰기 폭(12px 글자에서 약 3px)만큼 띄운다
  thumbLabel: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 3,
  },
  thumbWord: {
    fontFamily: fonts.body,
    fontSize: 12,
    lineHeight: 16,
    color: colors.text,
  },
  selected: {
    borderColor: colors.accent,
  },
  swatch: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    borderWidth: 2,
    borderColor: 'transparent',
  },
  // 밤 바탕과 비슷한 어두운 색도 보이게 밝은 테두리를 두른다
  swatchColor: {
    width: 30,
    height: 30,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: colors.outline,
  },
});
