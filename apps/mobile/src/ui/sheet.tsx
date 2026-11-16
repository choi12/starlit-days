// 화면 아래에 붙어 뜨는 창. 바깥을 누르거나, 「닫기」나 기기의 뒤로 가기로 닫는다
import type { ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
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
      <View style={local.root}>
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
          <ScrollView style={local.list} contentContainerStyle={local.items}>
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
      </View>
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
