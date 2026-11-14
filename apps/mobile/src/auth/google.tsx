// 기기의 구글 계정으로 ID 토큰을 받고, 구글이 그리는 로그인 버튼을 보인다(iOS·Android)
import {
  GoogleOneTapSignIn,
  GoogleSignInButton,
  isErrorWithCode,
  isSuccessResponse,
  statusCodes,
} from 'react-native-nitro-google-signin';
import { GOOGLE_IOS_CLIENT_ID, GOOGLE_WEB_CLIENT_ID } from '../config';

export const googleSignInAvailable = true;

let configured = false;

function configure(): void {
  if (configured) return;
  GoogleOneTapSignIn.configure({
    webClientId: GOOGLE_WEB_CLIENT_ID,
    iosClientId: GOOGLE_IOS_CLIENT_ID,
    // Android에서 이 앱에 로그인한 계정이 하나면 조용한 재로그인이 계정 창 없이 끝난다
    autoSelectOnSignIn: true,
  });
  configured = true;
}

// 버튼을 누른 사람에게 구글 계정 창을 보인다. 창을 닫으면 null
export async function signInInteractively(): Promise<string | null> {
  configure();
  await GoogleOneTapSignIn.checkPlayServices();
  const response = await GoogleOneTapSignIn.presentExplicitSignIn();
  return isSuccessResponse(response) ? response.data.idToken : null;
}

// 앱 세션이 끝났을 때 이전에 로그인한 계정으로 새 ID 토큰을 받는다.
// iOS는 화면 없이, Android는 계정이 하나면 손댈 필요 없는 시트가 잠깐 보인다. 안 되면 null
export async function signInSilently(): Promise<string | null> {
  configure();
  try {
    const response = await GoogleOneTapSignIn.signIn();
    return isSuccessResponse(response) ? response.data.idToken : null;
  } catch {
    return null;
  }
}

// 이 기기의 구글 로그인을 지운다. Android는 다음 로그인에서 자동 선택도 멈춘다
export async function signOutOfGoogle(): Promise<void> {
  configure();
  await GoogleOneTapSignIn.signOut().catch(() => undefined);
}

// 계정을 지운 뒤 구글의 앱 연결(권한)을 끊는다. iOS는 지금 로그인한 사용자만 끊을 수 있어 먼저 되살린다.
// 서버의 회원은 이미 지웠으므로 실패해도 막지 않는다(구글 계정 설정에서 사용자가 직접 끊을 수 있다)
export async function revokeGoogleAccess(): Promise<void> {
  configure();
  try {
    let user = GoogleOneTapSignIn.getCurrentUser()?.user;
    if (!user) {
      const response = await GoogleOneTapSignIn.signIn();
      if (isSuccessResponse(response)) user = response.data.user;
    }
    if (user) await GoogleOneTapSignIn.revokeAccess(user.id);
  } catch {
    // 아래에서 로그인 상태만 지운다
  }
  await signOutOfGoogle();
}

// 구글 로그인 라이브러리의 오류 가운데 사용자가 고칠 수 있는 것의 안내. 그 밖에는 null
export function googleErrorMessage(error: unknown): string | null {
  if (
    isErrorWithCode(error) &&
    error.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE
  ) {
    return '구글 Play 서비스를 쓸 수 없어 로그인할 수 없어요. 업데이트한 뒤 다시 해 주세요.';
  }
  return null;
}

// 구글 브랜드 지침이 권하는 구글이 그리는 버튼(iOS GIDSignInButton, Android 구글 Play 서비스의 버튼 그림)
export function GoogleButton({
  onPress,
  disabled,
}: {
  onPress: () => void;
  disabled: boolean;
}) {
  return (
    <GoogleSignInButton
      // 앱 화면을 밝게 고정해서(app.json userInterfaceStyle) 밝은 버튼을 쓴다
      colorScheme="light"
      size="wide"
      signInBehavior="none"
      onPress={onPress}
      disabled={disabled}
      accessibilityLabel="구글 계정으로 계속하기"
      testID="google-sign-in"
    />
  );
}
