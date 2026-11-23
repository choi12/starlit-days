// 앱의 서버 데이터 캐시(TanStack Query)를 내려 주는 Provider. 로그인한 회원 화면을 벗어나면 캐시를 비우고,
// 앱이 다시 앞으로 오면 기기 시간대를 먼저 알린 뒤 보이는 화면의 데이터를 다시 받게 한다
import {
  type QueryClient,
  QueryClientProvider,
  focusManager,
} from '@tanstack/react-query';
import { type ReactNode, useEffect, useEffectEvent, useState } from 'react';
import { AppState } from 'react-native';
import { useAuth } from '../auth/auth-context';
import { createQueryClient } from './client';

type Props = {
  // 테스트가 재시도를 끈 클라이언트를 넘긴다. 앱은 넘기지 않는다
  client?: QueryClient;
  children: ReactNode;
};

export function QueryProvider({ client: given, children }: Props) {
  const { status, refreshTimeZone } = useAuth();
  const [client] = useState(() => given ?? createQueryClient());

  // 로그아웃·계정 삭제·정지·가입 단계로 가면 받아 둔 데이터를 지운다. 다음에 들어오는 회원에게 앞 회원의 데이터가 보이지 않는다
  const signedIn = status === 'signed-in';
  useEffect(() => {
    if (!signedIn) client.clear();
  }, [client, signedIn]);

  // 앱이 다시 앞으로 오면 기기 시간대를 먼저 알린다(그 사이 시간대가 바뀌면 오늘이 바뀐다). 그 뒤 포커스를 알려 보이는 화면의 쿼리가 다시 받는다.
  // 라이브러리 기본(브라우저의 화면 보임 이벤트) 대신 AppState를 들어 iOS·Android·웹이 같게 움직인다(react-native-web의 AppState도 화면 보임을 듣는다)
  // (https://tanstack.com/query/latest/docs/framework/react/react-native)
  const beforeFocus = useEffectEvent(() =>
    refreshTimeZone().catch(() => undefined),
  );
  useEffect(() => {
    focusManager.setEventListener((setFocused) => {
      const subscription = AppState.addEventListener('change', (state) => {
        if (state === 'active') void beforeFocus().then(() => setFocused(true));
        else setFocused(false);
      });
      return () => subscription.remove();
    });
    // 내려가면 듣기를 끊는다(앱에서는 내려가지 않고, 테스트에서 다음 화면이 앞 화면의 함수를 부르지 않게 한다)
    return () => focusManager.setEventListener(() => undefined);
  }, []);

  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
