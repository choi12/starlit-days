// 화면 아래에 붙어 뜨는 창. 바깥을 누르거나, 「닫기」나 기기의 뒤로 가기로 닫는다. 입력 칸이 있으면 키보드 위로 올라간다
import type { ReactNode } from 'react';
import {
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, fonts, styles } from './styles';
import { Text } from './text';

type Props = {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
};

export function Sheet({ visible, title, onClose, children }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      {/* 키보드가 창을 가리지 않게 키보드만큼 아래를 띄운다. Android도 앱이 화면 끝까지 그려서 창이 저절로 줄지 않는다 */}
      <KeyboardAvoidingView behavior="padding" style={local.root}>
        {/* 바깥 어두운 곳. 화면 읽기 프로그램은 아래 「닫기」 버튼을 쓴다 */}
        <Pressable
          testID="sheet-backdrop"
          accessible={false}
          onPress={onClose}
          style={[StyleSheet.absoluteFill, local.backdrop]}
        />
        <View
          accessibilityViewIsModal
          style={[local.panel, { paddingBottom: insets.bottom + 16 }]}
        >
          <Text style={local.title} accessibilityRole="header">
            {title}
          </Text>
          {/* 키보드가 떠 있어도 버튼을 한 번에 누른다(기본값은 첫 누르기로 키보드만 내린다) */}
          <ScrollView
            style={local.list}
            contentContainerStyle={local.items}
            keyboardShouldPersistTaps="handled"
          >
            {children}
          </ScrollView>
          <Pressable
            accessibilityRole="button"
            onPress={onClose}
            style={styles.quietButton}
          >
            <Text style={styles.quietButtonText}>닫기</Text>
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const local = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  backdrop: {
    backgroundColor: 'rgba(8, 6, 40, 0.6)',
  },
  // 넓은 웹 화면에서도 휴대폰 화면 폭으로 둔다
  panel: {
    width: '100%',
    maxWidth: 480,
    maxHeight: '80%',
    gap: 16,
    paddingTop: 20,
    paddingHorizontal: 20,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    backgroundColor: colors.background,
  },
  title: {
    fontFamily: fonts.body,
    fontSize: 18,
    lineHeight: 26,
    fontWeight: '700',
    color: colors.text,
  },
  list: {
    flexGrow: 0,
  },
  items: {
    gap: 8,
  },
});
