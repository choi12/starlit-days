// 설정 화면. 웹 체험판의 체험 계정이면 맨 위 「체험판」 안내(마을이 지워지는 때), 「내 정보」(캐릭터 꾸미기·닉네임·핸들), 「앱 설정」(하루가 바뀌는 시각·차단한 이웃), 「이용 안내」(이용 규칙·문의하기),
// 「계정」(로그아웃·계정 삭제) 묶음마다 제목 아래 둥근 카드 하나에 줄(왼쪽 이름, 오른쪽 값)로 모은다
import { buttonIcon, type ButtonIconName } from '@starlit-days/pixel-art';
import { router } from 'expo-router';
import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAccountActions } from '../../auth/account-actions';
import { useAuth } from '../../auth/auth-context';
import { momentLabel } from '../../auth/suspension';
import { CONTACT_EMAIL } from '../../config';
import { dayStartLabel } from '../../day-settings';
import { PixelArt } from '../../ui/pixel-art';
import { useTabBarSpace } from '../../ui/tab-bar';
import { colors, fonts, styles } from '../../ui/styles';
import { Text } from '../../ui/text';

export default function SettingsScreen() {
  // 서버에 닿지 못해 내 정보가 없으면 「이용 안내」와 「계정」만 보인다
  const { me, signOut } = useAuth();
  const { error, busy, contact, remove } = useAccountActions(
    '계정과 기록이 바로 지워지고 되돌릴 수 없어요. 신고·정지 기록은 1년 동안 보관해요.',
  );
  const insets = useSafeAreaInsets();
  const tabSpace = useTabBarSpace();

  return (
    <ScrollView
      style={local.scroll}
      contentContainerStyle={[
        local.content,
        // 떠 있는 탭 판이 마지막 줄을 가리지 않게 아래를 비운다
        { paddingTop: insets.top + 16, paddingBottom: tabSpace },
      ]}
    >
      <Text style={styles.title} accessibilityRole="header">
        설정
      </Text>
      {me?.demo && (
        <Section title="체험판">
          <View style={local.info}>
            <Text style={local.infoText}>
              구글 로그인 없이 둘러보는 체험 계정이에요. 이웃은 시연용으로 만든
              회원이고, 이 마을은 {momentLabel(me.demo.expiresAt)}에 지워져요.
            </Text>
          </View>
        </Section>
      )}
      {me && (
        <Section title="내 정보">
          {me.avatar && (
            <Row
              icon="person"
              label="캐릭터 꾸미기"
              disabled={busy}
              onPress={() => router.push('/avatar')}
            />
          )}
          {me.nickname && (
            <Row
              icon="tag"
              label="닉네임"
              value={me.nickname}
              disabled={busy}
              onPress={() => router.push('/nickname')}
            />
          )}
          {/* 체험 회원은 실제 회원과 같은 핸들을 차지하지 않게 서버가 바꾸기를 막는다 */}
          <Row
            icon="at"
            label="핸들"
            value={`@${me.handle}`}
            note={me.demo ? '체험판에서는 바꿀 수 없어요' : undefined}
            disabled={busy}
            onPress={me.demo ? undefined : () => router.push('/handle')}
          />
        </Section>
      )}
      {me && (
        <Section title="앱 설정">
          {me.dayStartHour !== null && (
            <Row
              icon="moon"
              label="하루가 바뀌는 시각"
              value={dayStartLabel(me.dayStartHour)}
              disabled={busy}
              onPress={() => router.push('/day-start')}
            />
          )}
          <Row
            icon="block"
            label="차단한 이웃"
            disabled={busy}
            onPress={() => router.push('/blocks')}
          />
        </Section>
      )}
      <Section title="이용 안내">
        <Row
          icon="book"
          label="이용 규칙"
          disabled={busy}
          onPress={() => router.push('/rules')}
        />
        <Row
          icon="mail"
          label="문의하기"
          value={CONTACT_EMAIL}
          disabled={busy}
          onPress={() => void contact()}
        />
      </Section>
      <Section title="계정">
        <Row
          icon="door"
          label="로그아웃"
          disabled={busy}
          onPress={signOut}
          end
        />
        <Row
          icon="trash"
          label="계정 삭제"
          danger
          disabled={busy}
          onPress={() => void remove()}
          end
        />
      </Section>
      {error && (
        <Text style={styles.error} accessibilityRole="alert">
          {error}
        </Text>
      )}
    </ScrollView>
  );
}

// 묶음 제목과 둥근 카드. 보이는 줄 사이에 가는 선을 긋는다
function Section({ title, children }: { title: string; children: ReactNode }) {
  // 조건으로 빠진 줄(false)은 세지 않는다
  const rows = Children.toArray(children);
  return (
    <View style={local.section}>
      <Text style={local.sectionTitle} accessibilityRole="header">
        {title}
      </Text>
      <View style={local.card}>
        {rows.map((row, index) => (
          <Fragment key={index}>
            {index > 0 && <View style={local.divider} />}
            {row}
          </Fragment>
        ))}
      </View>
    </View>
  );
}

type RowProps = {
  // 이름 왼쪽의 도트 아이콘
  icon: ButtonIconName;
  label: string;
  // 오른쪽에 보이는 지금 값(닉네임, 핸들 등)
  value?: string;
  // 줄 아래의 작은 안내
  note?: string;
  // 없으면 누를 수 없는 줄이라 꺾쇠를 두지 않는다
  onPress?: () => void;
  disabled: boolean;
  // 되돌릴 수 없는 일(계정 삭제)이라 이름을 경고 색으로
  danger?: boolean;
  // 다른 화면으로 가지 않고 그 자리에서 끝나는 일(로그아웃, 계정 삭제)이라 오른쪽 꺾쇠를 두지 않는다
  end?: boolean;
};

// 카드 안의 한 줄. 다른 화면으로 가는 줄은 오른쪽에 꺾쇠를 둔다
function Row({
  icon,
  label,
  value,
  note,
  onPress,
  disabled,
  danger,
  end,
}: RowProps) {
  const content = (
    <>
      <View style={local.line}>
        <View style={local.icon} aria-hidden>
          <PixelArt
            grid={buttonIcon(icon, danger ? colors.danger : colors.muted)}
            cell={2}
          />
        </View>
        <Text style={[local.label, danger && local.danger]}>{label}</Text>
        {value !== undefined && <Text style={local.value}>{value}</Text>}
        {onPress && !end && <View style={local.chevron} />}
      </View>
      {note && <Text style={local.note}>{note}</Text>}
    </>
  );
  if (!onPress) return <View style={local.row}>{content}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        local.row,
        pressed && local.pressed,
        disabled && styles.disabled,
      ]}
    >
      {content}
    </Pressable>
  );
}

const local = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.background,
  },
  // 넓은 웹 화면에서도 줄이 한 줄로 길게 늘어나지 않게 폭을 둔다
  content: {
    gap: 20,
    paddingHorizontal: 24,
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
  },
  section: {
    gap: 8,
  },
  sectionTitle: {
    paddingHorizontal: 4,
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    color: colors.muted,
  },
  card: {
    borderRadius: 16,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 16,
    backgroundColor: colors.outline,
  },
  row: {
    minHeight: 52,
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 16,
    paddingVertical: 12,
  },
  line: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  pressed: {
    backgroundColor: colors.surface,
  },
  // 누르는 줄이 아닌 안내 글
  info: {
    paddingHorizontal: 16,
    paddingVertical: 14,
  },
  infoText: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.text,
  },
  // 아이콘(10칸 × 2) 자리를 같은 폭으로 둬서 이름이 한 줄로 맞는다
  icon: {
    width: 22,
    alignItems: 'center',
  },
  label: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
  },
  // 줄 아래 안내. 아이콘 자리(22)와 간격(12)만큼 들여 이름과 줄을 맞춘다
  note: {
    marginLeft: 34,
    fontFamily: fonts.body,
    fontSize: 13,
    lineHeight: 18,
    color: colors.muted,
  },
  danger: {
    color: colors.danger,
  },
  value: {
    flexShrink: 1,
    textAlign: 'right',
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
  },
  // 오른쪽 꺾쇠. 두 변만 그린 네모를 45도 돌린다
  chevron: {
    width: 8,
    height: 8,
    marginRight: 2,
    borderTopWidth: 2,
    borderRightWidth: 2,
    borderColor: colors.muted,
    transform: [{ rotate: '45deg' }],
  },
});
