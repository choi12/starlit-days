// 앱이 직접 그리는 공통 확인 창과 짧은 알림(토스트). 루트 레이아웃이 DialogHost를 한 번 두고,
// confirm()(ui/confirm.ts)과 showToast()가 띄운다. 세 플랫폼이 같은 모양이고 웹은 휴대폰 틀 안에 뜬다
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Overlay } from './overlay';
import { colors, fonts, styles } from './styles';
import { Text } from './text';

type ConfirmRequest = {
  title: string;
  message: string;
  confirmText: string;
  subject?: string;
  resolve: (ok: boolean) => void;
};

// 떠 있는 DialogHost가 등록한 여는 함수. 아직 없으면(테스트처럼 호스트 없이 그린 화면) 확인 창은 취소로 끝난다
let openConfirm: ((request: ConfirmRequest) => void) | null = null;
let openToast: ((message: string) => void) | null = null;

// 토스트를 보이는 시간(ms)
export const TOAST_MS = 2200;

export function requestConfirm(
  title: string,
  message: string,
  confirmText: string,
  subject?: string,
): Promise<boolean> {
  return new Promise((resolve) => {
    if (openConfirm)
      openConfirm({ title, message, confirmText, subject, resolve });
    else resolve(false);
  });
}

export function showToast(message: string) {
  openToast?.(message);
}

export function DialogHost() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const [toast, setToast] = useState<{ id: number; message: string } | null>(
    null,
  );

  useEffect(() => {
    openConfirm = (next) =>
      setRequest((now) => {
        // 앞 창이 떠 있는데 새로 열면 앞 창은 취소로 끝낸다
        now?.resolve(false);
        return next;
      });
    openToast = (message) =>
      setToast((now) => ({ id: (now?.id ?? 0) + 1, message }));
    return () => {
      openConfirm = null;
      openToast = null;
    };
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  function close(ok: boolean) {
    request?.resolve(ok);
    setRequest(null);
  }

  return (
    <>
      <Overlay visible={request !== null} onRequestClose={() => close(false)}>
        <View style={local.backdrop}>
          {request && (
            <View style={local.card} role="alertdialog">
              <Text style={local.title} accessibilityRole="header">
                {request.title}
              </Text>
              {request.subject !== undefined && (
                <View style={local.subject}>
                  <Text style={local.subjectText}>{request.subject}</Text>
                </View>
              )}
              {request.message !== '' && (
                <Text style={local.message}>{request.message}</Text>
              )}
              <View style={local.buttons}>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => close(false)}
                  style={({ pressed }) => [
                    styles.quietButton,
                    local.button,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.quietButtonText}>취소</Text>
                </Pressable>
                <Pressable
                  accessibilityRole="button"
                  onPress={() => close(true)}
                  style={({ pressed }) => [
                    styles.button,
                    local.button,
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={styles.buttonText}>{request.confirmText}</Text>
                </Pressable>
              </View>
            </View>
          )}
        </View>
      </Overlay>
      {toast && (
        <View style={local.toastWrap} pointerEvents="none">
          <View style={local.toast} role="status" aria-live="polite">
            <Text style={local.toastText}>{toast.message}</Text>
          </View>
        </View>
      )}
    </>
  );
}

const local = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(5, 4, 20, 0.6)',
  },
  card: {
    width: '100%',
    maxWidth: 360,
    gap: 12,
    padding: 22,
    borderRadius: 20,
    backgroundColor: colors.raised,
  },
  title: {
    fontFamily: fonts.body,
    fontSize: 18,
    lineHeight: 26,
    fontWeight: '700',
    color: colors.text,
  },
  // 무엇에 하는 일인지(회원의 글)를 설명과 나눠 어두운 칸에 굵게 보인다
  subject: {
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 12,
    backgroundColor: colors.background,
  },
  subjectText: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.text,
  },
  message: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    color: colors.muted,
  },
  buttons: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 8,
  },
  button: {
    flex: 1,
    paddingHorizontal: 12,
  },
  // 하단 탭 바와 할 일 ＋ 단추 위에 뜬다
  toastWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 120,
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  toast: {
    maxWidth: 360,
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: colors.cream,
    backgroundColor: colors.tabBar,
  },
  toastText: {
    fontFamily: fonts.body,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '700',
    color: colors.cream,
    textAlign: 'center',
  },
});
