// 「친구」 탭. 「친구」(오늘 창문 불빛, 모습 상자 안 「⋯」에 친구 끊기·신고하기·차단하기),
// 「신청」(안에서 「받은 신청」 수락·거절과 「보낸 신청」 「신청했어요」·취소를 작은 탭으로 나눈다), 「찾기」(핸들 검색과 내 핸들) 세 탭으로 나누고,
// 받은 신청이 있으면 「신청」 글자 오른쪽 위에 빨간 점을 걸치며 처음 열 때 그 탭부터 연다. 모습·닉네임을 누르면 그 사람의 방(방 열쇠)이 열린다.
// 보일 때마다 다시 받고, 받으면 「친구」 탭 아이콘의 점을 지우고 받은 목록의 가장 늦은 소식까지 본 것으로 남긴다
import { useIsFocused } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isUnauthenticated } from '../../auth/api';
import { errorMessage } from '../../auth/messages';
import { type MenuMember, MemberMenu } from '../../blocks/member-menu';
import { FriendList } from '../../friends/friend-list';
import { HandleSearch } from '../../friends/handle-search';
import { friendLimitMessage } from '../../friends/messages';
import {
  useAcceptRequest,
  useCancelRequest,
  useFriendsQuery,
  useRejectRequest,
} from '../../friends/queries';
import { type RequestTab, RequestList } from '../../friends/request-list';
import { showToast } from '../../ui/dialog';
import { type SegmentedTab, SegmentedTabs } from '../../ui/segmented-tabs';
import { colors, styles } from '../../ui/styles';
import { useTabBarSpace } from '../../ui/tab-bar';
import { Text } from '../../ui/text';

type Tab = 'friends' | 'requests' | 'search';

export default function FriendsScreen() {
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();
  const focused = useIsFocused();
  // 화면이 보일 때마다 다시 받는다. 친구 방에서 차단하고 돌아오면 그 친구가 빠진다
  const query = useFriendsQuery(focused);
  const friends = query.data ?? null;
  const accept = useAcceptRequest();
  const reject = useRejectRequest();
  const cancel = useCancelRequest();
  // 신청을 처리하지 못한 까닭
  const [actionError, setActionError] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuMember | null>(null);
  const [tab, setTab] = useState<Tab>('friends');
  const [requestTab, setRequestTab] = useState<RequestTab>('received');
  // 여는 탭을 정했는지. 처음 받은 목록에 받은 신청이 있으면 「신청」 탭으로 옮기고, 그 전에 탭을 눌렀으면 그대로 둔다
  // (https://react.dev/learn/you-might-not-need-an-effect#adjusting-some-state-when-a-prop-changes)
  const [opened, setOpened] = useState(false);
  if (friends && !opened) {
    setOpened(true);
    if (friends.received.length > 0) setTab('requests');
  }

  // 신청 하나를 처리한다. 그동안 신청 버튼을 모두 막는다
  async function answer(send: () => Promise<unknown>): Promise<boolean> {
    setActionError(null);
    try {
      await send();
      return true;
    } catch (caught) {
      if (!isUnauthenticated(caught))
        setActionError(friendLimitMessage(caught) ?? errorMessage(caught));
      return false;
    }
  }

  function selectTab(next: Tab) {
    setOpened(true);
    setTab(next);
  }

  const received = friends?.received.length ?? 0;
  const tabs: SegmentedTab<Tab>[] = [
    { key: 'friends', label: '친구' },
    received > 0
      ? {
          key: 'requests',
          label: '신청',
          dot: true,
          accessibilityLabel: `신청, 받은 신청 ${received}개`,
        }
      : { key: 'requests', label: '신청' },
    { key: 'search', label: '찾기' },
  ];
  const busy = accept.isPending || reject.isPending || cancel.isPending;
  // 다시 로그인하지 못했으면 로그인 화면으로 넘어가서 알릴 것이 없다
  const error =
    actionError ??
    (query.error && !isUnauthenticated(query.error)
      ? errorMessage(query.error)
      : null);

  return (
    <>
      <ScrollView
        style={local.scroll}
        contentContainerStyle={[
          local.content,
          // 떠 있는 탭 판이 마지막 줄을 가리지 않게 아래를 비운다
          { paddingTop: insets.top + 16, paddingBottom: tabSpace },
        ]}
      >
        <Text style={styles.title} accessibilityRole="header">
          친구
        </Text>
        <SegmentedTabs tabs={tabs} selected={tab} onSelect={selectTab} />

        {/* 목록을 받지 못했거나 신청을 처리하지 못했으면 목록을 보이는 두 탭에서 알린다 */}
        {error && tab !== 'search' && (
          <View style={local.group}>
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
            {!friends && (
              <Pressable
                accessibilityRole="button"
                onPress={() => void query.refetch()}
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

        {tab === 'friends' && friends && (
          <View style={local.group}>
            <FriendList
              friends={friends.friends}
              onMenu={(name, roomKey) => setMenu({ name, target: { roomKey } })}
            />
          </View>
        )}

        {tab === 'requests' && friends && (
          <View style={local.group}>
            <RequestList
              received={friends.received}
              sent={friends.sent}
              tab={requestTab}
              onTab={setRequestTab}
              busy={busy}
              // 수락한 신청은 친구 목록으로 옮겨 가고 창문 불빛이 있어 다시 받는다
              onAccept={(id) =>
                void answer(() => accept.mutateAsync(id)).then(
                  (ok) => ok && showToast('친구가 되었어요!'),
                )
              }
              onReject={(id) => void answer(() => reject.mutateAsync(id))}
              onCancel={(id) => void answer(() => cancel.mutateAsync(id))}
            />
          </View>
        )}

        {tab === 'search' && (
          <View style={local.group}>
            <HandleSearch focused={focused} />
          </View>
        )}
      </ScrollView>
      {/* 끊거나 차단하면 그 친구가 빠진 목록을 다시 받는다 */}
      <MemberMenu
        member={menu}
        onClose={() => setMenu(null)}
        onBlocked={() => void query.refetch()}
        onUnfriended={() => void query.refetch()}
      />
    </>
  );
}

const local = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.background,
  },
  // 넓은 웹 화면에서도 목록이 한 줄로 길게 늘어나지 않게 폭을 둔다
  content: {
    gap: 16,
    paddingHorizontal: 24,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  group: {
    gap: 12,
  },
});
