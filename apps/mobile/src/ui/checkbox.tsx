// 체크 칸과 그 옆 글. 가입 화면의 「만 14세 이상」과 닉네임 화면의 「이용 규칙에 동의해요」가 같이 쓴다
import { Pressable, StyleSheet, View } from 'react-native';
import { colors, fonts, styles } from './styles';
import { Text } from './text';

type Props = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
};

export function Checkbox({ checked, onChange, label }: Props) {
  return (
    <Pressable
      accessibilityRole="checkbox"
      aria-checked={checked}
      onPress={() => onChange(!checked)}
      style={local.row}
    >
      <View style={[local.box, checked && local.boxChecked]}>
        {checked && <Text style={local.check}>✓</Text>}
      </View>
      <Text style={styles.body}>{label}</Text>
    </Pressable>
  );
}

const local = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 48,
  },
  box: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.outline,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxChecked: {
    borderColor: colors.accent,
    backgroundColor: colors.accent,
  },
  check: {
    fontFamily: fonts.body,
    fontWeight: '700',
    color: colors.onAccent,
  },
});
