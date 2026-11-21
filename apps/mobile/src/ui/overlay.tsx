// 화면 위에 겹쳐 뜨는 자리. iOS·Android는 RN Modal이고, 넓은 화면의 휴대폰 비율 상자 안에서는 그 상자 자리에 맞춘다
// (웹은 overlay.web.tsx가 휴대폰 틀 안에 그린다)
import { useContext } from 'react';
import { Modal, View } from 'react-native';
import { type OverlayProps, OverlayRectContext } from './frame-context';

export function Overlay({ visible, onRequestClose, children }: OverlayProps) {
  const rect = useContext(OverlayRectContext);
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onRequestClose}
    >
      {rect ? (
        <View
          style={{
            position: 'absolute',
            left: rect.x,
            top: rect.y,
            width: rect.width,
            height: rect.height,
            overflow: 'hidden',
            borderRadius: 28,
          }}
        >
          {children}
        </View>
      ) : (
        children
      )}
    </Modal>
  );
}
