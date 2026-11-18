// 「내 방」 탭. 화면 전체에 내 캐릭터와 펫이 사는 방을 그리고, 위에 별 수·가득 찬 병 수와 꾸미기·소식·설정 버튼, 그 아래 오른쪽에 「방명록」 버튼을 둔다.
// 소식 화면에서 보지 않은 방문·응원이 있으면 소식 버튼에, 내 방명록에서 보지 않은 글이 있으면 「방명록」 버튼에 빨간 점이 뜬다.
// 친구 화면에서 보지 않은 친구 소식은 받은 방 응답으로 하단 「이웃」 탭 아이콘의 점을 고친다.
// 열 때마다 그동안 모은 별을 병에 떨어뜨리고, 펫이 아직 이름을 묻지 않았으면 그 뒤에 묻는다(누르면 이름 창).
// 꾸미기 상태에서는 물건 칸을 눌러 그 칸에 놓을 물건을 고르고, 「모은 물건」 화면으로 간다
import {
  JAR_CAPACITY,
  ROOM_ITEM_KINDS,
  ROOM_ITEM_NAMES,
  gear,
  letter,
  miniJar,
  newsDot,
  spark,
  type PlacedItem,
} from '@starlit-days/pixel-art';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useEffectEvent, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isUnauthenticated } from '../../auth/api';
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
import { SlotTargets } from '../../room/slot-targets';
import { useStarDrop } from '../../room/star-drop';
import { HUD_HEIGHT, HUD_TOP, hud, hudInset } from '../../ui/hud';
import { useReduceMotion } from '../../ui/motion';
import { PixelArt } from '../../ui/pixel-art';
import { styles } from '../../ui/styles';
import { Text } from '../../ui/text';

const STAR_ICON = spark(5);
const JAR_ICON = miniJar();
const GEAR_ICON = gear();
const LETTER_ICON = letter();
const NEWS_DOT = newsDot();
// 방을 받기 전에는 물건 없이 그린다. 그릴 때마다 배경을 다시 만들지 않게 같은 배열을 쓴다
const NO_ITEMS: PlacedItem[] = [];

export default function RoomScreen() {
  const { me, reloadMe, withSession, savePetName } = useAuth();
  const [, setFriendNews] = useFriendNews();
  const [room, setRoom] = useState<api.Room | null>(null);
  const [error, setError] = useState<string | null>(null);
  // 꾸미기 상태와 그때 받는 모은 물건, 누른 칸의 창
  const [editing, setEditing] = useState(false);
  const [items, setItems] = useState<api.CollectedItem[] | null>(null);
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

  async function fetchRoom(): Promise<api.Room> {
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

  function openSlot(next: SlotTarget) {
    setSheetError(null);
    setTarget(next);
  }

  // 놓거나 빼면 창을 닫고 방과 모은 물건을 다시 받는다
  async function place(item: api.CollectedItem, slot: number | null) {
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
  // 꾸미기 상태는 「완료」를 누를 때까지 두고, 「모은 물건」 화면에서 돌아오면 바뀐 물건을 다시 받는다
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
                <Pressable
                  accessibilityRole="button"
                  onPress={() => router.push('/items')}
                  style={hud.pill}
                >
                  <Text style={hud.count}>모은 물건</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={finishEditing}
                  style={hud.pill}
                >
                  <Text style={hud.count}>완료</Text>
                </Pressable>
              </>
            ) : (
              <>
                {drop.stars !== null ? (
                  <View
                    accessible
                    accessibilityLabel={`별 ${inJar}개 / ${JAR_CAPACITY}개, 가득 찬 병 ${full}개`}
                    style={[hud.pill, local.stats]}
                  >
                    <View style={local.statRow}>
                      <View style={local.statIcon}>
                        <PixelArt grid={STAR_ICON} cell={3} />
                      </View>
                      <Text
                        style={hud.count}
                      >{`${inJar}/${JAR_CAPACITY}`}</Text>
                    </View>
                    <View style={local.statRow}>
                      <View style={local.statIcon}>
                        <PixelArt grid={JAR_ICON} cell={2} />
                      </View>
                      <Text style={hud.count}>{`×${full}`}</Text>
                    </View>
                  </View>
                ) : (
                  <View />
                )}
                <View style={local.buttons}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="방 꾸미기"
                    onPress={startEditing}
                    style={hud.pill}
                  >
                    <Text style={hud.count}>꾸미기</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={
                      room?.news ? '소식, 새 소식 있음' : '소식'
                    }
                    onPress={() => router.push('/news')}
                    style={[hud.pill, local.square]}
                  >
                    <PixelArt grid={LETTER_ICON} cell={2} />
                    {room?.news && (
                      <View testID="news-dot" style={local.dot}>
                        <PixelArt grid={NEWS_DOT} cell={2} />
                      </View>
                    )}
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="설정"
                    onPress={() => router.push('/settings')}
                    style={[hud.pill, local.square]}
                  >
                    <PixelArt grid={GEAR_ICON} cell={2} />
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
                  style={styles.quietButton}
                >
                  <Text style={styles.quietButtonText}>다시 불러오기</Text>
                </Pressable>
              )}
            </View>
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
  // 좁은 화면(320dp)에서도 오른쪽 버튼 셋이 들어가게 별 수와 가득 찬 병 수를 두 줄로 쌓는다.
  // 높이 44 안에 글자 줄(20)과 병 아이콘(22)이 들어간다
  stats: {
    flexDirection: 'column',
    alignItems: 'flex-start',
    justifyContent: 'center',
    gap: 0,
  },
  statRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  // 별(15dp)과 병(18dp) 아이콘의 폭을 맞춰 숫자가 같은 줄에서 시작한다
  statIcon: {
    width: 18,
    alignItems: 'center',
  },
  // 편지(26×20dp, 버튼 가운데) 오른쪽 위 모서리에 겹친다
  dot: {
    position: 'absolute',
    top: 6,
    right: 4,
  },
});
