// 방명록 글 한 줄. 왼쪽에 쓴 사람의 모습, 오른쪽 위에 닉네임·(비밀글이면 자물쇠)·쓴 때·휴지통·「⋯」, 그 아래 크림색 말풍선에 글을 둔다.
// 글을 볼 수 없는 비밀글은 말풍선 대신 「비밀글이에요」 자리다. 모습과 닉네임을 누르면 그 사람의 방으로 간다(화면 읽기 프로그램에는 모습 버튼 하나로 알린다)
import { avatarWithPet, lockIcon, trashIcon } from '@starlit-days/pixel-art';
import type { GuestbookEntryView } from '@starlit-days/shared';
import { Pressable, StyleSheet, View } from 'react-native';
import { MoreButton } from '../blocks/more-button';
import { PixelArt } from '../ui/pixel-art';
import { colors, fonts } from '../ui/styles';
import { Text } from '../ui/text';
import { timeAgo } from './time-ago';

// 닉네임이 생기기 전에 쓰고 아직 짓지 않은 이웃을 부르는 이름
export const NO_NAME = '이웃';
const TRASH = trashIcon();
const LOCK = lockIcon();

type Props = {
  entry: GuestbookEntryView;
  // 「n분 전」을 셀 기기 시각
  now: number;
  // 쓴 사람의 모습·닉네임을 누르면 그 사람의 방으로 간다
  onOpen: () => void;
  // 지울 수 없는 글(남의 글, 글을 볼 수 없는 비밀글)이면 null이다
  onRemove: (() => void) | null;
  // 내 글이면 메뉴가 없어 null이다
  onMore: (() => void) | null;
};

export function EntryRow({ entry, now, onOpen, onRemove, onMore }: Props) {
  const name = entry.nickname ?? NO_NAME;
  return (
    <View style={local.entry}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={entry.mine ? '내 방 가기' : `${name}의 방 가기`}
        onPress={onOpen}
        style={local.art}
      >
        <PixelArt grid={avatarWithPet(entry.avatar)} cell={1} />
      </Pressable>
      <View style={local.entryText}>
        <View style={local.meta}>
          <Text style={local.name} onPress={onOpen}>
            {name}
          </Text>
          {entry.secret && entry.body !== null && (
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel="비밀글"
            >
              <PixelArt grid={LOCK} cell={2} />
            </View>
          )}
          <Text style={local.time}>{timeAgo(entry.createdAt, now)}</Text>
          {onRemove && (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={`${name}의 글 지우기`}
              onPress={onRemove}
              hitSlop={10}
            >
              <PixelArt grid={TRASH} cell={2} />
            </Pressable>
          )}
          {onMore && (
            <MoreButton
              label={`${name}의 글 메뉴`}
              onPress={onMore}
              style={local.more}
            />
          )}
        </View>
        {/* 말풍선의 왼쪽 위 모서리만 덜 둥글게 해 쓴 사람 쪽을 가리킨다 */}
        {entry.body === null ? (
          <View style={[local.say, local.hidden]}>
            <PixelArt grid={LOCK} cell={2} />
            <Text style={local.hiddenText}>비밀글이에요</Text>
          </View>
        ) : (
          <View style={local.say}>
            <Text style={local.sayText}>{entry.body}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

const local = StyleSheet.create({
  entry: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
  },
  // 도트 캐릭터는 밝은 보라 상자 위에 그린다
  art: {
    padding: 4,
    borderRadius: 10,
    backgroundColor: colors.artBackdrop,
  },
  entryText: {
    flex: 1,
    gap: 6,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  name: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    color: colors.text,
  },
  // 휴지통(18×20dp)과 같은 높이로 둔다
  more: {
    height: 20,
  },
  time: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 20,
    color: colors.muted,
  },
  say: {
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderTopLeftRadius: 4,
    backgroundColor: colors.cream,
  },
  sayText: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 23,
    color: colors.onPrimary,
  },
  // 글을 볼 수 없는 비밀글. 말풍선 자리를 흐린 바탕으로 남긴다
  hidden: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.surface,
  },
  hiddenText: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 23,
    color: colors.muted,
  },
});
