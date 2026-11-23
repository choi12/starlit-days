// 친구 탭의 회원 한 줄. 모습 상자(넘기면 안 오른쪽 위에 「⋯」)와 닉네임, 그 옆이나 아래에 버튼을 둔다. 모습·닉네임을 누르면 그 사람의 방이 열린다
import { avatarWithPet } from '@starlit-days/pixel-art';
import type { Friend } from '@starlit-days/shared';
import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { MoreButton } from '../blocks/more-button';
import { PixelArt } from '../ui/pixel-art';
import { colors, fonts } from '../ui/styles';
import { Text } from '../ui/text';

// 닉네임이 생기기 전에 들어와 아직 짓지 않은 회원을 부르는 이름
export const NO_NAME = '이웃';

export const openRoom = (roomKey: string) =>
  router.push({ pathname: '/rooms/[key]', params: { key: roomKey } });

type Props = {
  avatar: Friend['avatar'];
  nickname: string | null;
  roomKey: string;
  // true면 닉네임 오른쪽에 children을 한 줄로, 아니면 닉네임 아래에 둔다(좁은 화면에서 신청 버튼 둘이 닉네임을 밀어내지 않게)
  row?: boolean;
  // 넘기면 모습 상자 안 오른쪽 위에 「⋯」을 둔다(소식 화면의 응원한 이웃과 같은 자리. 8자 닉네임이 320dp 화면에서 밀려나지 않게)
  onMenu?: () => void;
  children: ReactNode;
  // 닉네임 줄 아래에 둘 것(친구의 「놀러 가기」)
  footer?: ReactNode;
};

export function Member({
  avatar,
  nickname,
  roomKey,
  row,
  onMenu,
  children,
  footer,
}: Props) {
  const name = nickname ?? NO_NAME;
  const open = () => openRoom(roomKey);
  return (
    <View style={local.member}>
      <View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${name}의 방 가기`}
          onPress={open}
          style={local.art}
        >
          <PixelArt grid={avatarWithPet(avatar)} cell={2} />
        </Pressable>
        {onMenu && (
          <MoreButton
            label={`${name} 메뉴`}
            color={colors.text}
            hitSlop={4}
            dot={3}
            onPress={onMenu}
            style={local.more}
          />
        )}
      </View>
      <View style={local.stack}>
        <View style={row ? local.side : local.stack}>
          <Text style={local.name} onPress={open}>
            {name}
          </Text>
          {children}
        </View>
        {footer}
      </View>
    </View>
  );
}

// 회원 줄 안에 버튼을 한 줄로 늘어놓는 칸
export function MemberActions({ children }: { children: ReactNode }) {
  return <View style={local.actions}>{children}</View>;
}

const local = StyleSheet.create({
  member: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  // 도트 캐릭터는 밝은 보라 상자 위에 그린다
  art: {
    padding: 6,
    borderRadius: 12,
    backgroundColor: colors.artBackdrop,
  },
  side: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  stack: {
    flex: 1,
    gap: 8,
  },
  name: {
    flexShrink: 1,
    flexGrow: 1,
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '700',
    color: colors.text,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  // 모습 상자 안 오른쪽 위의 작은 메뉴 버튼(바탕 없이 흰 점 셋). 캐릭터는 왼쪽, 펫은 아래라 그 자리가 비어 있다
  more: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 24,
    height: 18,
  },
});
