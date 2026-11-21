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
  if (!visible) return null;
  return createPortal(
    <View style={StyleSheet.absoluteFill} aria-modal role="dialog">
      {children}
    </View>,
    host,
  );
}
