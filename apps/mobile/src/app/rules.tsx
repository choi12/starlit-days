// 이용 규칙 화면. 설정의 「이용 규칙」에서 열어 동의한 규칙을 다시 읽는다
import { RULES_VERSION } from '@starlit-days/shared';
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CONTACT_EMAIL } from '../config';
import { RulesText } from '../rules/rules-text';
import { colors, styles } from '../ui/styles';
import { Text } from '../ui/text';

export default function RulesScreen() {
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
        onPress={() => router.back()}
        style={[styles.smallButton, local.back]}
      >
        <Text style={styles.smallButtonText}>돌아가기</Text>
      </Pressable>
      <Text style={styles.title} accessibilityRole="header">
        이용 규칙
      </Text>
      <RulesText />
      <Text style={styles.body}>
        {`궁금한 점이나 앱에서 신고하기 어려운 일은 메일(${CONTACT_EMAIL})로 알려 주세요.`}
      </Text>
      <Text style={styles.note}>{`${RULES_VERSION} 판`}</Text>
    </ScrollView>
  );
}

const local = StyleSheet.create({
  scroll: {
    flex: 1,
    backgroundColor: colors.background,
  },
  // 넓은 웹 화면에서도 글이 한 줄로 길게 늘어나지 않게 폭을 둔다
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
});
