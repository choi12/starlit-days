// 체크 칸과 그 옆 글. 가입 화면의 「만 14세 이상」, 닉네임 화면의 「이용 규칙에 동의해요」, 방명록 쓰는 판의 「비밀글」이 같이 쓴다
import type { Grid } from '@starlit-days/pixel-art';
import { Pressable, StyleSheet, View } from 'react-native';
import { PixelArt } from './pixel-art';
import { colors, fonts, styles } from './styles';
import { Text } from './text';

type Props = {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  // 글 앞에 두는 도트 아이콘(칸 2dp)
  icon?: Grid;
};

export function Checkbox({ checked, onChange, label, icon }: Props) {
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
      {icon && <PixelArt grid={icon} cell={2} />}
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
