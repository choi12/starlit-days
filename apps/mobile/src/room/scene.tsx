// 내 방 세로 장면. 배경(놓인 물건 포함)은 한 장으로 그리고 지금 병·사람·펫·창밖 반짝임만 그 위에 얹어 움직인다.
// 펫을 누르면 말풍선으로 한마디 하며 반응하고, 그동안 모은 별이 병에 떨어지면 반짝 눈으로 보다가 말한다.
// 이름을 묻는 펫은 반짝 눈으로 서서 누를 때까지 말풍선을 띄운다
import {
  JAR_CAPACITY,
  ROOM_CORE_W,
  ROOM_MIN_H,
  roomBackground,
  roomLayout,
  starJar,
  type Avatar,
  type JarFall,
  type PlacedItem,
  type RoomStyle,
  type RoomLayout,
} from '@starlit-days/pixel-art';
import { useMemo } from 'react';
import { PixelRatio, StyleSheet, View } from 'react-native';
import { PixelArt, fitCell } from '../ui/pixel-art';
import type { Place } from './frames';
import { Residents } from './residents';
import { ShelfMore, shelfJars } from './shelf';
import type { PetCue } from './star-drop';
import { TWINKLE_GAP, Twinkle } from './twinkle';

// 넓은 웹 화면에서도 방이 휴대폰 화면처럼 보이게 둔 폭(dp)
export const MAX_SCENE_WIDTH = 480;
export const MAX_CELL = 4;

export type SceneFit = {
  // 칸 하나의 크기(dp, 기기 화소의 정수배)
  cell: number;
  layout: RoomLayout;
  // 배경을 가운데에 맞추려고 왼쪽으로 민 거리(dp, 0 이하)
  left: number;
};

// width×height(dp) 화면에서 위쪽 inset(dp)을 상태 표시가 덮을 때의 칸 크기와 배치.
// 폭에 가운데 120칸, 덮인 곳 아래 높이에 ROOM_MIN_H칸이 들어가는 칸 크기 중 작은 쪽이다(낮은 웹 창에서 바닥이 잘리지 않는다)
export function fitScene(
  width: number,
  height: number,
  inset: number,
): SceneFit {
  const cell = Math.min(
    fitCell(width, ROOM_CORE_W, MAX_CELL),
    fitCell(height - inset, ROOM_MIN_H, MAX_CELL),
  );
  const w = Math.ceil(width / cell);
  return {
    cell,
    layout: roomLayout(w, Math.ceil(height / cell), Math.ceil(inset / cell)),
    left: PixelRatio.roundToNearestPixel((width - w * cell) / 2),
  };
}

type Props = SceneFit & {
  // 화면 읽기 프로그램이 읽을 방 설명
  label: string;
  avatar: Avatar | null;
  // 병에 쌓인 별 수(끝낸 할 일 수). 받기 전이면 null이고 병을 그리지 않는다
  stars: number | null;
  // 다음 별이 떨어지는 자리. 떨어지는 별이 없으면 null이다
  fall: JarFall | null;
  // 병이 막 가득 차서 가득 찬 병을 잠깐 보이는 중인지(그동안 선반의 작은 병은 늘지 않는다)
  fullJar: boolean;
  // 별을 떨어뜨리는 중인지. 그동안 펫은 반짝 눈으로 보고 사람은 웃는다
  dropping: boolean;
  // 말풍선에 보일 펫 이름
  name: string;
  // 펫이 할 말(별이 다 떨어진 뒤, 빈 병 안내, 이름에 답한 뒤). 말하기 시작하면 onCueShown을 부른다
  cue: PetCue | null;
  onCueShown: (id: number) => void;
  // 펫이 이름을 묻는 말. 다른 말이나 별 떨어지기가 끝나면 누를 때까지 띄우고, 말풍선이나 펫을 누르면 onAsk를 부른다
  ask: string | null;
  onAsk: () => void;
  // 방의 칸에 놓인 키울 물건. 배경과 함께 그린다
  items: readonly PlacedItem[];
  // 꾸민 방. 꾸미기 창에서 고르는 동안은 고른 것을 바로 보인다
  style: RoomStyle;
  // 사람·펫 움직임과 창밖 반짝임. 동작 줄이기를 켰거나 화면이 가려졌으면 끈다
  animate: boolean;
  // 펫을 누를 수 있는지. 꾸미기 상태에서는 칸 누르기와 섞이지 않게 끈다
  petActive: boolean;
};

export function RoomScene({
  cell,
  layout,
  left,
  label,
  avatar,
  stars,
  fall,
  fullJar,
  dropping,
  name,
  cue,
  onCueShown,
  ask,
  onAsk,
  items,
  style,
  animate,
  petActive,
}: Props) {
  const full =
    stars === null ? 0 : Math.floor(stars / JAR_CAPACITY) - (fullJar ? 1 : 0);
  const shelf = shelfJars(full);
  const background = useMemo(
    () => roomBackground(layout, shelf.shown, items, style),
    [layout, shelf.shown, items, style],
  );
  const jar = useMemo(
    () =>
      stars === null
        ? null
        : fullJar
          ? starJar(JAR_CAPACITY)
          : starJar(stars % JAR_CAPACITY, fall ?? undefined),
    [stars, fall, fullJar],
  );
  const at: Place = ({ x, y }) => ({
    position: 'absolute',
    left: left + x * cell,
    top: y * cell,
  });
  return (
    <View style={local.scene}>
      {/* Android는 배경을 텍스처로 한 번 그려 두고, 위의 작은 그림이 바뀔 때 배경의 칸들을 다시 그리지 않는다 */}
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={label}
        style={at({ x: 0, y: 0 })}
        renderToHardwareTextureAndroid
      >
        <PixelArt grid={background} cell={cell} />
      </View>
      <ShelfMore more={shelf.more} layout={layout} at={at} cell={cell} />
      {jar && (
        <View testID="room-jar" style={at(layout.jar)}>
          <PixelArt grid={jar} cell={cell} />
        </View>
      )}
      {animate &&
        layout.twinkles.map((p, n) => (
          <Twinkle
            key={`${p.x}-${p.y}`}
            testID="room-twinkle"
            // 반짝임(3×3)의 가운데가 별 자리에 온다
            style={at({ x: p.x - 1, y: p.y - 1 })}
            cell={cell}
            first={500 + n * TWINKLE_GAP}
            period={layout.twinkles.length * TWINKLE_GAP}
          />
        ))}
      {avatar && (
        // 동작 줄이기를 바꾸거나 화면에 돌아오면 첫 장면(펫은 처음 자리)부터 다시 움직인다
        <Residents
          key={String(animate)}
          avatar={avatar}
          layout={layout}
          at={at}
          cell={cell}
          left={left}
          animate={animate}
          petActive={petActive}
          dropping={dropping}
          name={name}
          cue={cue}
          onCueShown={onCueShown}
          ask={ask}
          onAsk={onAsk}
        />
      )}
    </View>
  );
}

const local = StyleSheet.create({
  scene: { ...StyleSheet.absoluteFill, overflow: 'hidden' },
});
