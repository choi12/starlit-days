// 앱 세션 토큰을 기기 보안 저장소(iOS Keychain, Android Keystore로 암호화한 저장소)에 둔다
import * as SecureStore from 'expo-secure-store';

const KEY = 'session-token';

export function loadSessionToken(): Promise<string | null> {
  return SecureStore.getItemAsync(KEY);
}

export function saveSessionToken(token: string): Promise<void> {
  return SecureStore.setItemAsync(KEY, token);
}

export function clearSessionToken(): Promise<void> {
  return SecureStore.deleteItemAsync(KEY);
}
