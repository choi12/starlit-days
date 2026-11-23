// 서버 데이터를 받는 화면을 테스트에서 그릴 때 감싸는 Provider. 그릴 때마다 새 캐시를 쓰고, 실패한 요청을 다시 보내지 않는다
import { type QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { type ReactNode, useState } from 'react';
import { createQueryClient } from '../src/query/client';

// 앱과 같은 클라이언트에서 재시도만 끈다. gcTime을 끝없이 두어 쓰지 않는 캐시(쿼리·뮤테이션)를 지우는 타이머가 테스트 뒤에 남지 않게 한다
// (https://tanstack.com/query/latest/docs/framework/react/guides/testing)
export function testQueryClient(): QueryClient {
  const client = createQueryClient();
  const defaults = client.getDefaultOptions();
  client.setDefaultOptions({
    queries: { ...defaults.queries, retry: false, gcTime: Infinity },
    mutations: { ...defaults.mutations, gcTime: Infinity },
  });
  return client;
}

// client를 넘기면 테스트가 캐시를 직접 채우거나 들여다본다
export function TestQuery({
  client,
  children,
}: {
  client?: QueryClient;
  children: ReactNode;
}) {
  const [own] = useState(() => client ?? testQueryClient());
  return <QueryClientProvider client={own}>{children}</QueryClientProvider>;
}
