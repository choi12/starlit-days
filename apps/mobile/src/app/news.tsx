// 「소식」 화면. 최근 30일 동안 날마다 놀러 온 이웃 수, 그중 응원한 이웃의 모습·닉네임, 받은 방명록 글 수를 줄마다 아이콘(집·하트·말풍선)과 함께 보여 주고,
// 본 소식의 시각을 서버에 남긴다. 응원한 이웃의 모습·닉네임을 누르면 그 이웃의 방이 열리고, 모습 상자 안 오른쪽 위의 「⋯」은 메뉴(신고하기·차단하기)를 연다.
// 차단하면 그 이웃이 빠진 소식을 다시 받는다(그 이웃의 방에서 차단하고 돌아와도 화면이 다시 보일 때 다시 받는다)
import {
  avatarWithPet,
  guestbookIcon,
  heart,
  visitIcon,
} from '@starlit-days/pixel-art';
import { router, useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { isUnauthenticated } from '../auth/api';
import { useAuth } from '../auth/auth-context';
import { errorMessage } from '../auth/messages';
import { type MenuMember, MemberMenu } from '../blocks/member-menu';
import { MoreButton } from '../blocks/more-button';
import * as api from '../news/api';
import { addDays, dateLabel } from '../todos/dates';
import { PixelArt } from '../ui/pixel-art';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';

const HEART = heart();
const HOUSE = visitIcon();
const BUBBLE = guestbookIcon();
// 닉네임이 생기기 전에 응원하고 아직 짓지 않은 이웃을 부르는 이름
const NO_NAME = '이웃';

// 오늘, 어제, 그 전은 「11월 16일 일요일」이다. 오늘은 서버가 센 내 오늘이다
function dayName(day: string, today: string): string {
  if (day === today) return '오늘';
  if (day === addDays(today, -1)) return '어제';
  return dateLabel(day);
}

export default function NewsScreen() {
  const { withSession } = useAuth();
  const insets = useSafeAreaInsets();
  const [news, setNews] = useState<api.News | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuMember | null>(null);
  // 늦게 온 앞 응답을 버린다
  const latest = useRef(0);

  // 받은 목록의 가장 늦은 소식까지 본 것으로 남긴다. 남기지 못하면 다음에 새 소식 점이 한 번 더 뜰 뿐이라 알리지 않는다
  function markSeen(seen: string) {
    withSession((token) => api.markNewsSeen(token, seen)).catch(() => {});
  }

  function load(): Promise<void> {
    const request = ++latest.current;
    return withSession(api.fetchNews).then(
      (next) => {
        if (request !== latest.current) return;
        setNews(next);
        setError(null);
        if (next.latest !== null) markSeen(next.latest);
      },
      (caught: unknown) => {
        // 다시 로그인하지 못했으면 로그인 화면으로 넘어간다
        if (request === latest.current && !isUnauthenticated(caught)) {
          setError(errorMessage(caught));
        }
      },
    );
  }

  // 화면이 보일 때마다 다시 받는다. 응원한 이웃의 방에서 그 이웃을 차단하고 돌아오면 그 이웃이 빠진다
  const focused = useIsFocused();
  const loadNews = useEffectEvent(() => {
    void load();
  });
  useEffect(() => {
    if (focused) loadNews();
  }, [focused]);

  return (
    <>
      <ScrollView
        style={local.scroll}
        contentContainerStyle={[
          local.content,
          { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 },
        ]}
      >
        <Pressable
          accessibilityRole="button"
          onPress={() => router.back()}
          style={[styles.smallButton, local.back]}
        >
          <Text style={styles.smallButtonText}>돌아가기</Text>
        </Pressable>
        <Text style={styles.title} accessibilityRole="header">
          소식
        </Text>
        <Text style={styles.note}>
          최근 30일 동안 내 방에 놀러 온 이웃과 응원이에요. 누가 놀러 왔는지는
          보이지 않고, 응원한 이웃의 모습과 닉네임만 보여요.
        </Text>

        {news?.days.length === 0 && (
          <Text style={styles.body}>
            아직 받은 소식이 없어요. 이웃이 내 방에 놀러 오거나 응원하거나
            방명록에 글을 남기면 여기에 모여요.
          </Text>
        )}

        {news?.days.map(({ day, visitors, guestbook, cheers }) => (
          <View key={day} style={local.group}>
            <Text style={local.heading} accessibilityRole="header">
              {dayName(day, news.today)}
            </Text>
            <View style={local.card}>
              <View style={local.line}>
                <View style={local.icon}>
                  <PixelArt grid={HOUSE} cell={2} />
                </View>
                <Text style={styles.body}>
                  이웃 <Text style={local.strong}>{`${visitors}명`}</Text>이
                  놀러 왔어요
                </Text>
              </View>
              {cheers.length > 0 && (
                <>
                  <View style={local.line}>
                    <View style={local.icon}>
                      <PixelArt grid={HEART} cell={2} />
                    </View>
                    <Text style={styles.body}>
                      그중{' '}
                      <Text style={local.strong}>{`${cheers.length}명`}</Text>이
                      응원했어요
                    </Text>
                  </View>
                  <View style={local.cheers}>
                    {cheers.map(({ id, avatar, nickname, roomKey }) => {
                      const name = nickname ?? NO_NAME;
                      const open = () =>
                        router.push({
                          pathname: '/rooms/[key]',
                          params: { key: roomKey },
                        });
                      return (
                        <View key={id} style={local.cheerer}>
                          <View>
                            <Pressable
                              accessibilityRole="button"
                              accessibilityLabel={`${name}의 방 가기`}
                              onPress={open}
                              style={local.cheer}
                            >
                              <PixelArt grid={avatarWithPet(avatar)} cell={2} />
                            </Pressable>
                            <MoreButton
                              label={`${name} 메뉴`}
                              color={colors.text}
                              hitSlop={4}
                              dot={3}
                              onPress={() =>
                                setMenu({ name, target: { cheerId: id } })
                              }
                              style={local.more}
                            />
                          </View>
                          <Text style={local.name} onPress={open}>
                            {name}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                </>
              )}
              {guestbook > 0 && (
                <View style={local.line}>
                  <View style={local.icon}>
                    <PixelArt grid={BUBBLE} cell={2} />
                  </View>
                  <Text style={styles.body}>
                    방명록에 글{' '}
                    <Text style={local.strong}>{`${guestbook}개`}</Text>를
                    남겼어요
                  </Text>
                </View>
              )}
            </View>
          </View>
        ))}

        {error && (
          <View style={local.group}>
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
            {!news && (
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
      </ScrollView>
      <MemberMenu
        member={menu}
        onClose={() => setMenu(null)}
        onBlocked={() => void load()}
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
  back: {
    alignSelf: 'flex-start',
  },
  group: {
    gap: 8,
  },
  heading: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.text,
  },
  card: {
    gap: 8,
    padding: 14,
    borderRadius: 14,
    backgroundColor: colors.surface,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  // 사람 수·글 수는 굵게 한다
  strong: {
    fontWeight: '700',
  },
  // 아이콘마다 폭이 달라도(하트 7칸, 집·말풍선 10칸) 글이 같은 자리에서 시작한다
  icon: {
    width: 20,
    alignItems: 'center',
  },
  cheers: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  // 모습 아래에 닉네임을 둔다. 닉네임이 모습보다 넓으면 그 폭을 쓴다
  cheerer: {
    alignItems: 'center',
    gap: 4,
  },
  // 모습 상자 안 오른쪽 위의 작은 메뉴 버튼(바탕 없이 흰 점 셋). 캐릭터는 왼쪽, 펫은 아래라 그 자리가 비어 있다
  more: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 24,
    height: 18,
  },
  name: {
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.text,
  },
  // 도트 캐릭터는 밝은 보라 상자 위에 그린다
  cheer: {
    padding: 6,
    borderRadius: 12,
    backgroundColor: colors.artBackdrop,
  },
});
