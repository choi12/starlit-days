// 이용 규칙 본문(shared의 RULES)을 그린다. 닉네임 화면과 이용 규칙 화면이 같이 쓴다
import { RULES } from '@starlit-days/shared';
import { StyleSheet, View } from 'react-native';
import { colors, fonts, styles } from '../ui/styles';
import { Text } from '../ui/text';

export function RulesText() {
  return (
    <View style={local.rules}>
      <Text style={styles.body}>{RULES.intro}</Text>
      {RULES.sections.map((section) => (
        <View key={section.title} style={local.section}>
          <Text style={local.heading} accessibilityRole="header">
            {section.title}
          </Text>
          {section.items.map((item) => (
            <View key={item} style={local.item}>
              <Text style={styles.body} aria-hidden>
                •
              </Text>
              <Text style={[styles.body, local.itemText]}>{item}</Text>
            </View>
          ))}
        </View>
      ))}
    </View>
  );
}

const local = StyleSheet.create({
  rules: {
    gap: 16,
  },
  section: {
    gap: 6,
  },
  heading: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.text,
  },
  item: {
    flexDirection: 'row',
    gap: 8,
  },
  // 글머리 기호 옆에서 남은 폭만 쓰고 줄을 바꾼다
  itemText: {
    flex: 1,
  },
});
