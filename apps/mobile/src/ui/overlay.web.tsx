// 웹에서 화면 위에 겹쳐 뜨는 자리. 휴대폰 틀이 있으면 그 화면 안에 그려 실제 앱처럼 틀 안에서 뜨고, 없으면 RN Modal(브라우저 전체)이다
import { useContext, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Modal, StyleSheet, View } from 'react-native';
import { OverlayHostContext, type OverlayProps } from './frame-context';

export function Overlay({ visible, onRequestClose, children }: OverlayProps) {
  const host = useContext(OverlayHostContext);

  // RN Modal처럼 Esc 키로 닫는다
  useEffect(() => {
    if (!host || !visible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onRequestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [host, visible, onRequestClose]);

  // 보일 때만 그린다. react-native-web Modal은 보이지 않아도 처음 그려질 때 body 끝에 자리를 만들고 z-index가 모두 같아서,
  // 늘 그려 두면 앱을 켤 때부터 있는 확인 창이 나중에 연 고르기 창 아래에 깔린다. 틀 안처럼 연 차례대로 쌓이게 한다
  if (!visible) return null;
  if (!host) {
    return (
      <Modal
        visible={visible}
        transparent
        animationType="fade"
        onRequestClose={onRequestClose}
      >
        {children}
      </Modal>
    );
  }
  return createPortal(
    <View style={StyleSheet.absoluteFill} aria-modal role="dialog">
      {children}
    </View>,
    host,
  );
}
