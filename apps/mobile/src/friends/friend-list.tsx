// 친구 탭의 「친구」 목록. 친구마다 오늘 창문 불빛, 닉네임 아래 「놀러 가기」, 모습 상자 안 「⋯」(친구 끊기·신고·차단)을 둔다
import { friendWindow } from '@starlit-days/pixel-art';
import type { Friend } from '@starlit-days/shared';
import { Pressable, View } from 'react-native';
import { PixelArt } from '../ui/pixel-art';
import { styles } from '../ui/styles';
import { Text } from '../ui/text';
import { Member, MemberActions, NO_NAME, openRoom } from './member';

const LIT = friendWindow(true);
const DARK = friendWindow(false);

type Props = {
  friends: Friend[];
  // 「⋯」을 누른 친구의 이름과 방 열쇠
  onMenu: (name: string, roomKey: string) => void;
};

export function FriendList({ friends, onMenu }: Props) {
  return (
    <>
      <Text style={styles.note}>
        친구 신청을 수락하면 친구가 돼요. 오늘 할 일을 하나라도 끝낸 친구는
        창문에 불이 켜져요.
      </Text>
      {friends.length === 0 && (
        <Text style={styles.body}>
          아직 친구가 없어요. 이웃 방이나 「찾기」로 찾은 방에서 「친구 신청」을
          누르고 상대가 수락하면 친구가 돼요.
        </Text>
      )}
      {friends.map((f) => {
        const name = f.nickname ?? NO_NAME;
        return (
          <Member
            key={f.roomKey}
            {...f}
            row
            onMenu={() => onMenu(name, f.roomKey)}
            footer={
              // 모습·닉네임을 눌러도 가지만, 방에 갈 수 있다는 것을 버튼으로 드러낸다
              <MemberActions>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`${name}의 방에 놀러 가기`}
                  onPress={() => openRoom(f.roomKey)}
                  style={({ pressed }) => [
                    styles.smallButton,
                    pressed && styles.smallPressed,
                  ]}
                >
                  <Text style={styles.smallButtonText}>놀러 가기</Text>
                </Pressable>
              </MemberActions>
            }
          >
            <View
              accessible
              accessibilityRole="image"
              accessibilityLabel={
                f.lit
                  ? `${name}의 창문, 오늘 불 켜짐`
                  : `${name}의 창문, 불 꺼짐`
              }
            >
              <PixelArt grid={f.lit ? LIT : DARK} cell={2} />
            </View>
          </Member>
        );
      })}
    </>
  );
}
