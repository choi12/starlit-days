// 「내 방」 탭(로그인한 회원의 첫 화면). 화면 전체에 내 캐릭터와 펫이 사는 방을 그리고, 위에 별 수·가득 찬 병 수와 꾸미기·소식 버튼, 그 아래 오른쪽에 「방명록」 버튼을 둔다.
// 소식 화면에서 보지 않은 방문·응원이 있으면 소식 버튼에, 내 방명록에서 보지 않은 글이 있으면 「방명록」 버튼에 빨간 점이 뜬다.
// 친구 화면에서 보지 않은 친구 소식은 받은 방 응답으로 하단 「친구」 탭 아이콘의 점을 고친다.
// 열 때마다 그동안 모은 별을 병에 떨어뜨리고, 펫이 아직 이름을 묻지 않았으면 그 뒤에 묻는다(누르면 이름 창).
// 꾸미기 상태에서는 물건 칸을 눌러 그 칸에 놓을 물건을 고르고, 「모은 물건」 화면으로 간다
import {
  DEFAULT_ROOM_STYLE,
  JAR_CAPACITY,
  buttonIcon,
  decorateIcon,
  roomStylePrice,
  type RoomStylePart,
  ROOM_ITEM_KINDS,
  ROOM_ITEM_NAMES,
  letter,
  miniJar,
  newsDot,
  spark,
  type PlacedItem,
  type RoomStyle,
} from '@starlit-days/pixel-art';
import {
  type CollectedItem,
  DAILY_STAR_CAP,
  type MyRoom,
} from '@starlit-days/shared';
import { router, useIsFocused, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError, isUnauthenticated } from '../../auth/api';
import { useAuth } from '../../auth/auth-context';
import { errorMessage } from '../../auth/messages';
import { useFriendNews } from '../../friends/friend-news-context';
import {
  GuestbookButton,
  belowGuestbookButton,
} from '../../guestbook/guestbook-button';
import { askNameLine, petName } from '../../pet/lines';
import { PetNameSheet } from '../../pet/name-sheet';
import * as api from '../../room/api';
import { MAX_SCENE_WIDTH, RoomScene, fitScene } from '../../room/scene';
import { SlotSheet, type SlotTarget } from '../../room/slot-sheet';
import { balanceLabel, shortCount } from '../../room/star-count';
import { RoomStyleSheet } from '../../room/style-sheet';
import { SlotTargets } from '../../room/slot-targets';
import { useStarDrop } from '../../room/star-drop';
import { showToast } from '../../ui/dialog';
import { successHaptic } from '../../ui/haptics';
import { HUD_HEIGHT, HUD_TOP, hud, hudInset } from '../../ui/hud';
import { HelpDot } from '../../ui/help-dot';
import {
  HelpBackdrop,
  TAIL_H,
  TipBold,
  TipBubble,
  TipText,
} from '../../ui/tip-bubble';
import { useTutorialTarget } from '../../tutorial/tutorial-targets';
import { useReduceMotion } from '../../ui/motion';
import { PixelArt } from '../../ui/pixel-art';
import { colors, styles } from '../../ui/styles';
import { Text } from '../../ui/text';

const STAR_ICON = spark(5);
const JAR_ICON = miniJar();
const ICON_BOX = buttonIcon('box', colors.cream);
const ICON_ROLLER = buttonIcon('roller', colors.cream);
const ICON_DONE = buttonIcon('done', colors.cream);
const DECORATE_ICON = decorateIcon();
// 내 방이 아닌 하단 탭의 주소. 여기로 옮기면 꾸미기 상태를 끝낸다
const OTHER_TABS = ['/neighbors', '/todos', '/friends', '/settings'];
const LETTER_ICON = letter();
const NEWS_DOT = newsDot();
// 방을 받기 전에는 물건 없이 그린다. 그릴 때마다 배경을 다시 만들지 않게 같은 배열을 쓴다
const NO_ITEMS: PlacedItem[] = [];

export default function RoomScreen() {
  const { me, reloadMe, withSession, savePetName } = useAuth();
  const [, setFriendNews] = useFriendNews();
  const [room, setRoom] = useState<MyRoom | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 꾸미기 상태와 그때 받는 모은 물건, 누른 칸의 창
  const [editing, setEditing] = useState(false);
  // 튜토리얼이 가리키는 별 상자와 꾸미기 버튼
  const statsTarget = useTutorialTarget('stats');
  const decorateTarget = useTutorialTarget('decorate');
  // 상태 표시를 누르면 띄우는 별·병 설명
  const [statsHelp, setStatsHelp] = useState(false);
  // 벽지·바닥 꾸미기 창과 그 창에서 고르는 중인 방(저장 전에는 이것을 그린다)
  const [styleOpen, setStyleOpen] = useState(false);
  const [styleDraft, setStyleDraft] = useState<RoomStyle | null>(null);
  const [buying, setBuying] = useState(false);
  const [styleError, setStyleError] = useState<string | null>(null);
  const [items, setItems] = useState<CollectedItem[] | null>(null);
  const [target, setTarget] = useState<SlotTarget | null>(null);
  const [busy, setBusy] = useState(false);
  const [sheetError, setSheetError] = useState<string | null>(null);
  // 이름 창과 그 저장
  const [naming, setNaming] = useState(false);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  // 탭 바를 뺀 화면 크기. 재기 전에는 방을 그리지 않는다
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  const focused = useIsFocused();
  // 다른 탭이나 화면으로 옮기면 설명을 닫는다(돌아왔을 때 떠 있지 않게)
  // (https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes)
  const [wasFocused, setWasFocused] = useState(focused);
  if (wasFocused !== focused) {
    setWasFocused(focused);
    if (!focused) setStatsHelp(false);
  }
  // 꾸미기 상태는 하단 탭으로 다른 탭에 가면 끝내고, 탭 위로 열리는 「모은 물건」 화면에 다녀오면 그대로 둔다
  // (놓기·빼기는 누를 때마다 저장해서 끝내도 잃는 것이 없다)
  const pathname = usePathname();
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    if (OTHER_TABS.includes(pathname)) {
      setEditing(false);
      setTarget(null);
    }
  }
  const reduce = useReduceMotion();
  const insets = useSafeAreaInsets();
  // 늦게 온 앞 응답을 버린다
  const latest = useRef(0);
  const latestItems = useRef(0);
  const width = size ? Math.min(size.width, MAX_SCENE_WIDTH) : 0;
  const height = size?.height ?? 0;
  const inset = hudInset(insets.top);
  const fit = useMemo(
    () => (width > 0 ? fitScene(width, height, inset) : null),
    [width, height, inset],
  );

  async function fetchRoom(): Promise<MyRoom> {
    // 앱을 켤 때 내 정보를 받지 못했으면 먼저 다시 받는다
    if (!me) await reloadMe();
    return withSession(api.fetchRoom);
  }

  function load(): Promise<void> {
    const request = ++latest.current;
    return fetchRoom().then(
      (next) => {
        if (request !== latest.current) return;
        setRoom(next);
        setFriendNews(next.friends);
        setError(null);
      },
      (caught: unknown) => {
        // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
        if (request === latest.current && !isUnauthenticated(caught)) {
          setError(errorMessage(caught));
        }
      },
    );
  }

  function loadItems(): Promise<void> {
    const request = ++latestItems.current;
    return withSession(api.fetchItems).then(
      (next) => {
        if (request !== latestItems.current) return;
        setItems(next);
        setSheetError(null);
      },
      (caught: unknown) => {
        if (request === latestItems.current && !isUnauthenticated(caught)) {
          setSheetError(errorMessage(caught));
        }
      },
    );
  }

  function startEditing() {
    setEditing(true);
    void loadItems();
  }

  function finishEditing() {
    setEditing(false);
    setTarget(null);
  }

  function openStyle() {
    setStyleDraft(room?.style ?? DEFAULT_ROOM_STYLE);
    setStyleError(null);
    setStyleOpen(true);
  }

  // 기본 아이템(값 0)은 늘 가진 것으로 본다
  function owns(part: RoomStylePart, name: string) {
    return (
      (roomStylePrice(part, name) ?? 0) === 0 ||
      !!room?.unlocks.some((u) => u.part === part && u.name === name)
    );
  }

  // 아이템을 별로 산다. 사면 산 아이템과 남은 별을 바로 고친다
  async function buy(part: RoomStylePart, name: string) {
    const price = roomStylePrice(part, name) ?? 0;
    setBuying(true);
    setStyleError(null);
    try {
      await withSession((token) => api.unlockRoomStyle(token, { part, name }));
      setRoom(
        (now) =>
          now && {
            ...now,
            unlocks: [...now.unlocks, { part, name }],
            balance: now.balance - price,
          },
      );
      successHaptic();
    } catch (caught) {
      if (isUnauthenticated(caught)) return;
      setStyleError(
        caught instanceof ApiError &&
          caught.status === 409 &&
          caught.code === 'not-enough-stars'
          ? '별이 모자라요.'
          : errorMessage(caught),
      );
    } finally {
      setBuying(false);
    }
  }

  // 꾸미기 창을 닫으면 산 아이템만 저장하고, 사지 않은 아이템은 꾸미기 전으로 되돌린다.
  // 저장하지 못하면 꾸미기 전 방으로 돌아가고 알린다
  async function closeStyle() {
    setStyleOpen(false);
    const draft = styleDraft;
    if (!draft || !room) {
      setStyleDraft(null);
      return;
    }
    const kept = Object.fromEntries(
      (Object.keys(draft) as RoomStylePart[]).map((part) => [
        part,
        owns(part, draft[part]) ? draft[part] : room.style[part],
      ]),
    ) as unknown as RoomStyle;
    const dropped = !sameStyle(kept, draft);
    if (sameStyle(kept, room.style)) {
      setStyleDraft(null);
      if (dropped) showToast('사지 않은 아이템은 저장하지 않았어요.');
      return;
    }
    try {
      await withSession((token) => api.saveRoomStyle(token, kept));
      setRoom((now) => now && { ...now, style: kept });
      showToast(
        dropped ? '사지 않은 아이템은 빼고 저장했어요.' : '방을 새로 꾸몄어요.',
      );
    } catch (caught) {
      if (!isUnauthenticated(caught)) setError(errorMessage(caught));
    } finally {
      setStyleDraft(null);
    }
  }

  function openSlot(next: SlotTarget) {
    setSheetError(null);
    setTarget(next);
  }

  // 놓거나 빼면 창을 닫고 방과 모은 물건을 다시 받는다
  async function place(item: CollectedItem, slot: number | null) {
    setBusy(true);
    setSheetError(null);
    try {
      await withSession((token) => api.placeItem(token, item.id, slot));
      setTarget(null);
      await Promise.all([load(), loadItems()]);
    } catch (caught) {
      if (!isUnauthenticated(caught)) setSheetError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }

  // 탭으로 올 때마다 받는다(오늘 탭에서 체크하고 오면 별이 늘어 있다).
  // 꾸미기 상태로 「모은 물건」 화면에서 돌아오면 바뀐 물건을 다시 받는다
  const loadRoom = useEffectEvent(() => {
    void load();
    if (editing) void loadItems();
  });
  useEffect(() => {
    if (focused) loadRoom();
  }, [focused]);

  const kind = me?.avatar?.pet ?? null;
  // 지금 펫이 아직 이름을 묻지 않았는지(답하면 「그대로 둘래」도 저장된다)
  const asking = kind !== null && me?.petNames[kind] === undefined;
  // 그동안 모은 별을 떨어뜨리는 동안은 쌓인 별까지만 센다. 이름을 묻는 동안 빈 병 안내는 답할 때까지 미룬다
  const drop = useStarDrop({
    userId: me?.id ?? null,
    room,
    focused,
    reduce,
    holdEmpty: asking,
  });

  function openNaming() {
    setNameError(null);
    setNaming(true);
  }

  // name이 null이면 「그대로 둘래」다. 저장하면 창을 닫고 펫이 고맙다고 한다
  async function answerName(name: string | null) {
    if (!kind) return;
    setNameBusy(true);
    setNameError(null);
    try {
      await savePetName(kind, name);
      setNaming(false);
      drop.answered(name === null ? 'kept' : 'named');
    } catch (caught) {
      if (!isUnauthenticated(caught)) setNameError(errorMessage(caught));
    } finally {
      setNameBusy(false);
    }
  }
  // 지금 병에 든 별과 가득 찬 병 수. 별이 병 하나만큼 차면(가득 찬 병을 잠깐 보인 뒤) 새 병을 채운다
  const full =
    drop.stars === null
      ? 0
      : Math.floor(drop.stars / JAR_CAPACITY) - (drop.fullJar ? 1 : 0);
  const inJar = drop.fullJar
    ? JAR_CAPACITY
    : drop.stars === null
      ? 0
      : drop.stars % JAR_CAPACITY;
  // 화면 읽기 프로그램이 읽을 놓인 물건 종류
  const placed = ROOM_ITEM_KINDS.filter((kind) =>
    room?.items.some((item) => item.kind === kind),
  ).map((kind) => ROOM_ITEM_NAMES[kind]);

  const shownStyle = styleDraft ?? room?.style ?? DEFAULT_ROOM_STYLE;
  // 보유 별(꾸미기를 사는 데 쓴다. 마이너스일 수 있다)
  const balance = room?.balance ?? 0;
  return (
    <View
      testID="room-screen"
      style={hud.screen}
      onLayout={({ nativeEvent: { layout } }) =>
        setSize((now) =>
          now?.width === layout.width && now.height === layout.height
            ? now
            : { width: layout.width, height: layout.height },
        )
      }
    >
      {/* 밝은 벽 위라 상태 표시줄 글자를 어둡게 한다. 다른 화면으로 가면 빠지면서 루트의 밝은 글자로 돌아간다 */}
      {focused && <StatusBar style="dark" />}
      {fit && (
        <View style={[hud.column, { width, height }]}>
          <RoomScene
            {...fit}
            label={
              placed.length > 0
                ? `내 캐릭터와 펫이 있는 방. 놓인 물건은 ${placed.join(', ')}`
                : '내 캐릭터와 펫이 있는 방'
            }
            avatar={me?.avatar ?? null}
            stars={drop.stars}
            fall={drop.fall}
            fullJar={drop.fullJar}
            dropping={drop.dropping}
            name={kind ? petName(kind, me?.petNames) : ''}
            cue={drop.cue}
            onCueShown={drop.cueShown}
            ask={kind && asking && drop.ready ? askNameLine(kind) : null}
            onAsk={openNaming}
            items={room?.items ?? NO_ITEMS}
            style={shownStyle}
            // 다른 탭에 있을 때는 멈춘다
            animate={focused && !reduce}
            petActive={!editing}
          />

          {editing && (
            <SlotTargets
              {...fit}
              placed={room?.items ?? NO_ITEMS}
              items={items}
              onPress={openSlot}
            />
          )}

          <View style={[hud.bar, { top: insets.top + HUD_TOP }]}>
            {editing ? (
              <>
                <View style={local.buttons}>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => router.push('/items')}
                    style={({ pressed }) => [
                      hud.pill,
                      pressed && hud.pillPressed,
                    ]}
                  >
                    <PixelArt grid={ICON_BOX} cell={2} />
                    <Text style={hud.count}>모은 물건</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    onPress={openStyle}
                    style={({ pressed }) => [
                      hud.pill,
                      pressed && hud.pillPressed,
                    ]}
                  >
                    <PixelArt grid={ICON_ROLLER} cell={2} />
                    <Text style={hud.count}>벽지·바닥</Text>
                  </Pressable>
                </View>
                <Pressable
                  accessibilityRole="button"
                  onPress={finishEditing}
                  style={({ pressed }) => [
                    hud.pill,
                    pressed && hud.pillPressed,
                  ]}
                >
                  <PixelArt grid={ICON_DONE} cell={2} />
                  <Text style={hud.count}>완료</Text>
                </Pressable>
              </>
            ) : (
              <>
                {drop.stars !== null ? (
                  <Pressable
                    ref={statsTarget}
                    accessibilityRole="button"
                    accessibilityLabel={`${balanceLabel(balance)}, 별빛 유리병 ${inJar}개 / ${JAR_CAPACITY}개, 가득 찬 유리병 ${full}개`}
                    accessibilityHint="누르면 보유 별과 별빛 유리병 설명을 보여요"
                    onPress={() => setStatsHelp((open) => !open)}
                    style={({ pressed }) => [
                      hud.pill,
                      local.stats,
                      pressed && hud.pillPressed,
                    ]}
                  >
                    {/* 별은 보유 별(꾸미기를 사면 준다), 병은 지금 병에 쌓인 별(진행)이다 */}
                    <View style={local.statRow}>
                      <PixelArt grid={STAR_ICON} cell={3} />
                      <Text style={hud.count}>{shortCount(balance)}</Text>
                    </View>
                    <View style={local.statDivider} />
                    <View style={local.statRow}>
                      <PixelArt grid={JAR_ICON} cell={2} />
                      <Text
                        style={hud.count}
                      >{`${inJar}/${JAR_CAPACITY}`}</Text>
                    </View>
                    <HelpDot />
                  </Pressable>
                ) : (
                  <View />
                )}
                <View style={local.buttons}>
                  {/* 스탠드와 안락의자 아이콘만 둔 네모 버튼이다. 글자를 두면 좁은 화면(360dp)에서 보유 별이 세 자리일 때 상태 알약과 부딪혔다 */}
                  <Pressable
                    ref={decorateTarget}
                    accessibilityRole="button"
                    accessibilityLabel="방 꾸미기"
                    onPress={startEditing}
                    style={({ pressed }) => [
                      hud.pill,
                      local.square,
                      pressed && hud.pillPressed,
                    ]}
                  >
                    <PixelArt grid={DECORATE_ICON} cell={2} />
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      room?.news ? '소식, 새 소식 있음' : '소식'
                    }
                    onPress={() => router.push('/news')}
                    style={({ pressed }) => [
                      hud.pill,
                      local.square,
                      pressed && hud.pillPressed,
                    ]}
                  >
                    <PixelArt grid={LETTER_ICON} cell={2} />
                    {room?.news && (
                      <View testID="news-dot" style={local.dot}>
                        <PixelArt grid={NEWS_DOT} cell={2} />
                      </View>
                    )}
                  </Pressable>
                </View>
              </>
            )}
          </View>

          {/* 꾸미기 상태에서는 물건 칸을 가리지 않게 뺀다 */}
          {!editing && (
            <GuestbookButton
              top={inset}
              onPress={() => router.push('/guestbook')}
              unseen={room?.guestbook}
            />
          )}

          {/* 설명은 방명록 버튼보다 뒤에 그려 그 위에 뜨게 한다. 말풍선 밖 어디를 눌러도 닫히게 화면 전체에 투명한 판을 먼저 깐다 */}
          {statsHelp && !editing && (
            <HelpBackdrop onPress={() => setStatsHelp(false)} />
          )}
          {statsHelp && !editing && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="보유 별과 별빛 유리병 설명 닫기"
              onPress={() => setStatsHelp(false)}
              style={[local.help, { top: inset + TAIL_H }]}
            >
              <TipBubble tail="up" tailX={40}>
                {/* 알약과 같은 별·유리병 그림 옆에 그 뜻을 적는다 */}
                <View style={local.tipRow}>
                  <View style={local.tipIcon}>
                    <PixelArt grid={STAR_ICON} cell={3} />
                  </View>
                  <View style={local.tipBody}>
                    <TipText>
                      <TipBold>보유 별</TipBold>
                    </TipText>
                    <TipText>
                      할 일을 <TipBold>그날</TipBold> 끝낼 때마다{' '}
                      <TipBold>1개씩</TipBold>(하루 최대 {DAILY_STAR_CAP}개)
                      받고, 아이템을 사면 <TipBold>줄어요</TipBold>. 별을 쓴 뒤
                      체크를 취소하면 <TipBold>마이너스</TipBold>가 될 수
                      있어요.
                    </TipText>
                  </View>
                </View>
                <View style={local.tipRow}>
                  <View style={local.tipIcon}>
                    <PixelArt grid={JAR_ICON} cell={2} />
                  </View>
                  <View style={local.tipBody}>
                    <TipText>
                      <TipBold>별빛 유리병</TipBold>
                    </TipText>
                    <TipText>
                      받은 별이 모두 쌓여서 아이템을 사도{' '}
                      <TipBold>줄지 않아요</TipBold>. {`${JAR_CAPACITY}개`}가
                      모이면 <TipBold>가득 찬 유리병</TipBold>이 되어 선반에
                      놓여요.
                    </TipText>
                  </View>
                </View>
              </TipBubble>
            </Pressable>
          )}

          {error && (
            <View
              style={[
                hud.notice,
                { top: editing ? inset : belowGuestbookButton(inset) },
              ]}
            >
              <Text style={styles.error} accessibilityRole="alert">
                {error}
              </Text>
              {!room && (
                <Pressable
                  accessibilityRole="button"
                  onPress={load}
                  style={({ pressed }) => [
                    styles.quietButton,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.quietButtonText}>다시 불러오기</Text>
                </Pressable>
              )}
            </View>
          )}

          {/* 열 때만 그린다(작은 방 미리보기를 닫혀 있는 동안 그리지 않는다) */}
          {styleOpen && (
            <RoomStyleSheet
              visible={styleOpen}
              style={shownStyle}
              balance={room?.balance ?? 0}
              owns={owns}
              buying={buying}
              error={styleError}
              onChange={(next) => {
                setStyleError(null);
                setStyleDraft(next);
              }}
              onBuy={(part, name) => void buy(part, name)}
              onClose={() => void closeStyle()}
            />
          )}
          <SlotSheet
            target={target}
            items={items}
            busy={busy}
            error={sheetError}
            onPlace={place}
            onClose={() => setTarget(null)}
          />
          <PetNameSheet
            kind={naming ? kind : null}
            mode="ask"
            busy={nameBusy}
            error={nameError}
            onAnswer={answerName}
            onClose={() => setNaming(false)}
          />
        </View>
      )}
    </View>
  );
}

const local = StyleSheet.create({
  buttons: {
    flexDirection: 'row',
    gap: 8,
  },
  square: {
    width: HUD_HEIGHT,
    paddingHorizontal: 0,
    justifyContent: 'center',
  },
  // 별 수와 가득 찬 병 수를 한 줄에 두고 사이에 얇은 선을 둔다
  stats: {
    gap: 10,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statDivider: {
    width: 1,
    height: 18,
    backgroundColor: colors.tabOff,
  },
  // 상태 표시 아래 왼쪽에 뜨는 설명 말풍선. 오른쪽 「방명록」 버튼과 겹치지 않게 폭을 줄인다
  // 줄마다 그림 옆 글 칸이 남는 폭을 받으므로 폭을 정해 둔다(정하지 않으면 Android는 글 칸을 0으로 줄인다)
  help: {
    position: 'absolute',
    left: 16,
    width: '72%',
    maxWidth: 320,
  },
  tipRow: {
    flexDirection: 'row',
    gap: 6,
  },
  // 별(15dp)과 병(18dp) 그림을 같은 폭 칸 가운데에 둔다
  tipIcon: {
    width: 18,
    alignItems: 'center',
    paddingTop: 2,
  },
  tipBody: {
    flex: 1,
    gap: 2,
  },
  // 편지(26×20dp, 버튼 가운데) 오른쪽 위 모서리에 겹친다
  dot: {
    position: 'absolute',
    top: 6,
    right: 4,
  },
});

const sameStyle = (a: RoomStyle, b: RoomStyle) =>
  a.wall === b.wall &&
  a.pattern === b.pattern &&
  a.floor === b.floor &&
  a.rug === b.rug &&
  a.curtain === b.curtain;
