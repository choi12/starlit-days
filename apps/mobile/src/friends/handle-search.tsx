// 친구 탭 「찾기」의 핸들 검색 칸과 결과, 내 핸들. 핸들이 정확히 같은 다른 회원 한 명만 찾고, 결과를 누르면 그 방이 열려 거기서 신청한다
import {
  HANDLE_MAX_LENGTH,
  HANDLE_MIN_LENGTH,
  normalizeHandle,
} from '@starlit-days/shared';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { isUnauthenticated } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { colors, fonts, styles } from '../ui/styles';
import { Text, TextInput } from '../ui/text';
import { handleInputProps } from './handle-input';
import { Member, MemberActions, openRoom } from './member';
import { isGone, useHandleQuery } from './queries';

// focused가 false면(다른 탭) 결과를 다시 받지 않는다
export function HandleSearch({ focused }: { focused: boolean }) {
  const { me } = useAuth();
  const [text, setText] = useState('');
  // 찾는 핸들. 「찾기」를 누를 때 정하고 글자를 고치면 지운다(찾은 핸들은 검색한 사람이 넣은 것이라 보여도 새로 드러나지 않는다)
  const [handle, setHandle] = useState<string | null>(null);
  // 보내기 전에 알리는 문구(빈 칸, 핸들 규칙, 내 핸들)
  const [notice, setNotice] = useState<string | null>(null);
  const query = useHandleQuery(handle, focused);

  function onChange(next: string) {
    setText(next);
    setHandle(null);
    setNotice(null);
  }

  function onSearch() {
    if (text.trim().replace(/^@/, '') === '') {
      setHandle(null);
      setNotice('찾을 핸들을 적어 주세요.');
      return;
    }
    const next = normalizeHandle(text);
    if (next === null) {
      setHandle(null);
      setNotice(
        `핸들은 영문·숫자·밑줄(_)로 ${HANDLE_MIN_LENGTH}~${HANDLE_MAX_LENGTH}자예요.`,
      );
      return;
    }
    if (next === me?.handle) {
      setHandle(null);
      setNotice('내 핸들이에요. 친구에게 알려 주세요.');
      return;
    }
    setNotice(null);
    // 같은 핸들을 다시 찾으면 다시 받는다
    if (next === handle) void query.refetch();
    else setHandle(next);
  }

  // 다시 로그인하지 못했으면 로그인 화면으로 넘어가서 알릴 것이 없다
  const message =
    notice ??
    (handle !== null && query.error && !isUnauthenticated(query.error)
      ? isGone(query.error)
        ? '이 핸들을 쓰는 이웃을 찾지 못했어요.'
        : errorMessage(query.error)
      : null);
  const match = handle !== null && !query.error ? query.data : undefined;
  const searching = handle !== null && query.isFetching;

  return (
    <>
      <Text style={styles.note}>
        친구의 핸들을 넣으면 그 방에 갈 수 있어요. 방에서 「친구 신청」을 눌러
        주세요.
      </Text>
      <View style={local.searchRow}>
        <TextInput
          {...handleInputProps}
          accessibilityLabel="찾을 핸들"
          value={text}
          onChangeText={onChange}
          placeholder="@핸들"
          placeholderTextColor={colors.muted}
          // 앞에 @를 붙여도 15자를 다 쓸 수 있게 한 자 더 받는다
          maxLength={HANDLE_MAX_LENGTH + 1}
          returnKeyType="search"
          onSubmitEditing={onSearch}
          style={local.input}
        />
        <Pressable
          accessibilityRole="button"
          aria-disabled={searching}
          disabled={searching}
          onPress={onSearch}
          style={({ pressed }) => [
            styles.smallButton,
            searching && styles.disabled,
            pressed && styles.smallPressed,
          ]}
        >
          <Text style={styles.smallButtonText}>찾기</Text>
        </Pressable>
      </View>
      {message && (
        <Text style={styles.note} accessibilityRole="alert">
          {message}
        </Text>
      )}
      {/* 「놀러 가기」는 닉네임 아래에 둔다. 옆에 두면 320dp에서 8자 닉네임이 줄지 않아 버튼이 화면 밖으로 밀린다 */}
      {match && (
        <Member {...match}>
          <Text style={styles.note}>{`@${handle}`}</Text>
          <MemberActions>
            <Pressable
              accessibilityRole="button"
              onPress={() => openRoom(match.roomKey)}
              style={({ pressed }) => [
                styles.smallButton,
                pressed && styles.smallPressed,
              ]}
            >
              <Text style={styles.smallButtonText}>놀러 가기</Text>
            </Pressable>
          </MemberActions>
        </Member>
      )}
      {/* 길게 눌러 복사할 수 있다. 다른 이웃에게는 보이지 않는다 */}
      {me && (
        <Text style={styles.note} selectable>
          {`내 핸들 @${me.handle} · ${me.demo ? '체험판에서는 바꿀 수 없어요.' : '설정에서 바꿀 수 있어요.'}`}
        </Text>
      )}
    </>
  );
}

const local = StyleSheet.create({
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  input: {
    flex: 1,
    minWidth: 0,
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.outline,
    backgroundColor: colors.surface,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.text,
  },
});
