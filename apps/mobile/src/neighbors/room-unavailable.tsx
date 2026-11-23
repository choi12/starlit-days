// 깊은 주소의 칸 번호나 방 열쇠가 틀렸을 때 이웃 방·방명록 화면 대신 보이는 화면. 요청은 보내지 않고 돌아가기만 둔다
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackButton } from '../ui/back-button';
import { colors, styles } from '../ui/styles';
import { Text } from '../ui/text';

export function RoomUnavailable() {
  const insets = useSafeAreaInsets();
  return (
    <View style={[local.screen, { paddingTop: insets.top + 16 }]}>
      <BackButton />
      <Text style={styles.body} accessibilityRole="alert">
        이 방은 열 수 없어요. 주소를 다시 확인해 주세요.
      </Text>
    </View>
  );
}

const local = StyleSheet.create({
  screen: {
    flex: 1,
    gap: 16,
    paddingHorizontal: 24,
    backgroundColor: colors.background,
  },
});
