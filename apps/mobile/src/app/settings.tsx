// 설정 화면. 웹 체험판의 체험 계정이면 맨 위 「체험판」 안내(마을이 지워지는 때), 「내 정보」(캐릭터 꾸미기·닉네임·핸들), 「앱 설정」(하루가 바뀌는 시각·차단한 이웃), 「이용 안내」(이용 규칙·문의하기),
// 「계정」(로그아웃·계정 삭제) 묶음마다 제목 아래 둥근 카드 하나에 줄(왼쪽 이름, 오른쪽 값)로 모은다
import { router } from 'expo-router';
import { Children, Fragment, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAccountActions } from '../auth/account-actions';
import { useAuth } from '../auth/auth-context';
import { momentLabel } from '../auth/suspension';
import { CONTACT_EMAIL } from '../config';
import { dayStartLabel } from '../day-settings';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';

export default function SettingsScreen() {
  // 서버에 닿지 못해 내 정보가 없으면 「이용 안내」와 「계정」만 보인다
  const { me, signOut } = useAuth();
  const { error, busy, contact, remove } = useAccountActions(
    '계정과 기록이 바로 지워지고 되돌릴 수 없어요.',
  );
  const insets = useSafeAreaInsets();

  return (
    <ScrollView
      style={local.scroll}
      contentContainerStyle={[
        local.content,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 24 },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        disabled={busy}
        onPress={() => router.back()}
        style={[styles.smallButton, local.back]}
      >
        <Text style={styles.smallButtonText}>돌아가기</Text>
      </Pressable>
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
              label="캐릭터 꾸미기"
              disabled={busy}
              onPress={() => router.push('/avatar')}
            />
          )}
          {me.nickname && (
            <Row
              label="닉네임"
              value={me.nickname}
              disabled={busy}
              onPress={() => router.push('/nickname')}
            />
          )}
          <Row
            label="핸들"
            value={`@${me.handle}`}
            disabled={busy}
            onPress={() => router.push('/handle')}
          />
        </Section>
      )}
      {me && (
        <Section title="앱 설정">
          {me.dayStartHour !== null && (
            <Row
              label="하루가 바뀌는 시각"
              value={dayStartLabel(me.dayStartHour)}
              disabled={busy}
              onPress={() => router.push('/day-start')}
            />
          )}
          <Row
            label="차단한 이웃"
            disabled={busy}
            onPress={() => router.push('/blocks')}
          />
        </Section>
      )}
      <Section title="이용 안내">
        <Row
          label="이용 규칙"
          disabled={busy}
          onPress={() => router.push('/rules')}
        />
        <Row
          label="문의하기"
          value={CONTACT_EMAIL}
          disabled={busy}
          onPress={() => void contact()}
        />
      </Section>
      <Section title="계정">
        <Row label="로그아웃" disabled={busy} onPress={signOut} end />
        <Row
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
  label: string;
  // 오른쪽에 보이는 지금 값(닉네임, 핸들 등)
  value?: string;
  onPress: () => void;
  disabled: boolean;
  // 되돌릴 수 없는 일(계정 삭제)이라 이름을 경고 색으로
  danger?: boolean;
  // 다른 화면으로 가지 않고 그 자리에서 끝나는 일(로그아웃, 계정 삭제)이라 오른쪽 꺾쇠를 두지 않는다
  end?: boolean;
};

// 카드 안의 한 줄. 다른 화면으로 가는 줄은 오른쪽에 꺾쇠를 둔다
function Row({ label, value, onPress, disabled, danger, end }: RowProps) {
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
      <Text style={[local.label, danger && local.danger]}>{label}</Text>
      {value !== undefined && <Text style={local.value}>{value}</Text>}
      {!end && <View style={local.chevron} />}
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
  back: {
    alignSelf: 'flex-start',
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 12,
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
  label: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    color: colors.text,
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
