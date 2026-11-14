// 로그인·가입·홈 화면이 함께 쓰는 임시 모양. 색·글꼴은 PR ③ 전에 정하는 공통 느낌에서 다시 정한다
import { StyleSheet } from 'react-native';

export const colors = {
  text: '#1f1d2b',
  muted: '#5d5a6e',
  accent: '#6d4fd8',
  danger: '#c0392b',
  border: '#d7d4e2',
  background: '#ffffff',
};

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    gap: 16,
    padding: 24,
    backgroundColor: colors.background,
  },
  title: {
    fontSize: 24,
    fontWeight: '600',
    color: colors.text,
  },
  body: {
    fontSize: 16,
    lineHeight: 24,
    color: colors.text,
  },
  note: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  error: {
    fontSize: 14,
    lineHeight: 20,
    color: colors.danger,
  },
  button: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    backgroundColor: colors.accent,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '600',
    color: '#ffffff',
  },
  quietButton: {
    minHeight: 48,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quietButtonText: {
    fontSize: 16,
    color: colors.text,
  },
  disabled: {
    opacity: 0.4,
  },
});
