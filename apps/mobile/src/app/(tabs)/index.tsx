// 「내 방」 탭(로그인한 회원의 첫 화면). 화면 전체에 내 캐릭터와 펫이 사는 방을 그리고, 위에 별 수·가득 찬 병 수와 꾸미기·소식 버튼, 그 아래 오른쪽에 「방명록」 버튼을 둔다.
// 소식 화면에서 보지 않은 방문·응원이 있으면 소식 버튼에, 내 방명록에서 보지 않은 글이 있으면 「방명록」 버튼에 빨간 점이 뜬다.
// 친구 화면에서 보지 않은 친구 소식은 받은 방 응답으로 하단 「친구」 탭 아이콘의 점을 고친다.
// 열 때마다 그동안 모은 별을 병에 떨어뜨리고, 펫이 아직 이름을 묻지 않았으면 그 뒤에 묻는다(누르면 이름 창).
// 꾸미기 상태에서는 물건 칸을 눌러 그 칸에 놓을 물건을 고르고, 「모은 물건」 화면으로 간다
import {
  DEFAULT_ROOM_STYLE,
  JAR_CAPACITY,
  ROOM_ITEM_KINDS,
  ROOM_ITEM_NAMES,
  type PlacedItem,
} from '@starlit-days/pixel-art';
import type { CollectedItem } from '@starlit-days/shared';
import { router, useIsFocused, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isUnauthenticated } from '../../auth/api';
import { useAuth } from '../../auth/auth-context';
import { errorMessage } from '../../auth/messages';
import {
  GuestbookButton,
  belowGuestbookButton,
} from '../../guestbook/guestbook-button';
import { askNameLine, petName } from '../../pet/lines';
import { PetNameSheet } from '../../pet/name-sheet';
import {
  useCollectedItemsQuery,
  useMyRoomQuery,
  usePlaceItem,
} from '../../room/queries';
import { RoomHud } from '../../room/room-hud';
import { MAX_SCENE_WIDTH, RoomScene, fitScene } from '../../room/scene';
import { SlotSheet, type SlotTarget } from '../../room/slot-sheet';
import { SlotTargets } from '../../room/slot-targets';
import { useStarDrop } from '../../room/star-drop';
import { StatsHelp } from '../../room/stats-help';
import { RoomStyleSheet } from '../../room/style-sheet';
import { useStyleEditor } from '../../room/use-style-editor';
import { hud, hudInset, HUD_TOP } from '../../ui/hud';
import { useReduceMotion } from '../../ui/motion';
import { styles } from '../../ui/styles';
import { Text } from '../../ui/text';

// 내 방이 아닌 하단 탭의 주소. 여기로 옮기면 꾸미기 상태를 끝낸다
const OTHER_TABS = ['/neighbors', '/todos', '/friends', '/settings'];
// 방을 받기 전에는 물건 없이 그린다. 그릴 때마다 배경을 다시 만들지 않게 같은 배열을 쓴다
const NO_ITEMS: PlacedItem[] = [];

export default function RoomScreen() {
  const { me, savePetName } = useAuth();
  const focused = useIsFocused();
  // 탭으로 올 때마다 받는다(할 일 탭에서 체크하고 오면 별이 늘어 있다)
  const roomQuery = useMyRoomQuery(focused);
  const room = roomQuery.data;
  // 꾸미기 상태와 누른 칸의 창
  const [editing, setEditing] = useState(false);
  // 꾸미기 상태에서만 모은 물건을 받는다. 「모은 물건」 화면에서 돌아오면 바뀐 물건을 다시 받는다
  const itemsQuery = useCollectedItemsQuery(focused, editing);
  const items = itemsQuery.data ?? null;
  const [target, setTarget] = useState<SlotTarget | null>(null);
  const place = usePlaceItem();
  const [placeError, setPlaceError] = useState<string | null>(null);
  // 상태 표시를 누르면 띄우는 별·병 설명
  const [statsHelp, setStatsHelp] = useState(false);
  // 벽지·바닥을 저장하지 못한 까닭. 다른 탭에 다녀오면 지운다
  const [saveError, setSaveError] = useState<string | null>(null);
  const styleEditor = useStyleEditor(room, setSaveError);
  // 이름 창과 그 저장
  const [naming, setNaming] = useState(false);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  // 탭 바를 뺀 화면 크기. 재기 전에는 방을 그리지 않는다
  const [size, setSize] = useState<{ width: number; height: number } | null>(
    null,
  );
  // 다른 탭이나 화면으로 옮기면 설명과 저장 실패 문구를 닫는다(돌아왔을 때 떠 있지 않게)
  // (https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes)
  const [wasFocused, setWasFocused] = useState(focused);
  if (wasFocused !== focused) {
    setWasFocused(focused);
    if (!focused) setStatsHelp(false);
    else setSaveError(null);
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
  const width = size ? Math.min(size.width, MAX_SCENE_WIDTH) : 0;
  const height = size?.height ?? 0;
  const inset = hudInset(insets.top);
  const fit = useMemo(
    () => (width > 0 ? fitScene(width, height, inset) : null),
    [width, height, inset],
  );

  function finishEditing() {
    setEditing(false);
    setTarget(null);
  }

  function openSlot(next: SlotTarget) {
    setPlaceError(null);
    setTarget(next);
  }

  // 놓거나 빼면 방과 모은 물건을 다시 받은 뒤 창을 닫는다
  async function placeItem(item: CollectedItem, slot: number | null) {
    setPlaceError(null);
    try {
      await place.mutateAsync({ id: item.id, slot });
      setTarget(null);
    } catch (caught) {
      if (!isUnauthenticated(caught)) setPlaceError(errorMessage(caught));
    }
  }

  const kind = me?.avatar?.pet ?? null;
  // 지금 펫이 아직 이름을 묻지 않았는지(답하면 「그대로 둘래」도 저장된다)
  const asking = kind !== null && me?.petNames[kind] === undefined;
  // 그동안 모은 별을 떨어뜨리는 동안은 쌓인 별까지만 센다. 이름을 묻는 동안 빈 병 안내는 답할 때까지 미룬다
  const drop = useStarDrop({
    userId: me?.id ?? null,
    room: room ?? null,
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

  const shownStyle = styleEditor.draft ?? room?.style ?? DEFAULT_ROOM_STYLE;
  // 받지 못했으면(다시 로그인하지 못했으면 로그인 화면으로 넘어가서 알리지 않는다) 문구와 다시 불러오기를 보인다
  const loadError =
    roomQuery.error && !isUnauthenticated(roomQuery.error)
      ? errorMessage(roomQuery.error)
      : null;
  const error = saveError ?? loadError;
  const sheetError =
    placeError ??
    (itemsQuery.error && !isUnauthenticated(itemsQuery.error)
      ? errorMessage(itemsQuery.error)
      : null);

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

          <RoomHud
            top={insets.top + HUD_TOP}
            editing={editing}
            stars={drop.stars}
            balance={room?.balance ?? 0}
            inJar={inJar}
            full={full}
            news={!!room?.news}
            onStats={() => setStatsHelp((open) => !open)}
            onDecorate={() => setEditing(true)}
            onNews={() => router.push('/news')}
            onItems={() => router.push('/items')}
            onStyle={styleEditor.start}
            onDone={finishEditing}
          />

          {/* 꾸미기 상태에서는 물건 칸을 가리지 않게 뺀다 */}
          {!editing && (
            <GuestbookButton
              top={inset}
              onPress={() => router.push('/guestbook')}
              unseen={room?.guestbook}
            />
          )}

          {/* 설명은 방명록 버튼보다 뒤에 그려 그 위에 뜨게 한다 */}
          {statsHelp && !editing && (
            <StatsHelp top={inset} onClose={() => setStatsHelp(false)} />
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
                  onPress={() => void roomQuery.refetch()}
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
          {styleEditor.open && (
            <RoomStyleSheet
              visible={styleEditor.open}
              style={shownStyle}
              balance={room?.balance ?? 0}
              owns={styleEditor.owns}
              buying={styleEditor.buying}
              error={styleEditor.error}
              onChange={styleEditor.change}
              onBuy={(part, name) => void styleEditor.buy(part, name)}
              onClose={() => void styleEditor.close()}
            />
          )}
          <SlotSheet
            target={target}
            items={items}
            busy={place.isPending}
            error={sheetError}
            onPlace={placeItem}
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
