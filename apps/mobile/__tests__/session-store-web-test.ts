// 웹 빌드의 세션 토큰 자리가 브라우저 저장소(localStorage)에 두었다 읽고 지우며, 사이트 데이터를 막은 브라우저에서는 메모리로 버티는지 확인하는 테스트
import {
  clearSessionToken,
  loadSessionToken,
  saveSessionToken,
} from '../src/auth/session-store.web';

// 테스트는 iOS로 돌아 window가 없어서 테스트마다 가짜 저장소를 둔다
function fakeStorage(storage: Partial<Storage>) {
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: storage },
    configurable: true,
  });
}

afterEach(async () => {
  await clearSessionToken().catch(() => undefined);
  delete (globalThis as { window?: unknown }).window;
});

test('토큰을 브라우저 저장소에 두어 다시 열어도 읽고, 지우면 없다', async () => {
  const saved = new Map<string, string>();
  fakeStorage({
    getItem: (key) => saved.get(key) ?? null,
    setItem: (key, value) => void saved.set(key, value),
    removeItem: (key) => void saved.delete(key),
  });

  await saveSessionToken('demo-1');
  expect([...saved.values()]).toEqual(['demo-1']);
  expect(await loadSessionToken()).toBe('demo-1');

  await clearSessionToken();
  expect(saved.size).toBe(0);
  expect(await loadSessionToken()).toBeNull();
});

test('저장소가 막혀 던지면 메모리에 두고, 지우면 메모리에서도 없다', async () => {
  const blocked = () => {
    throw new DOMException('막힘', 'SecurityError');
  };
  fakeStorage({ getItem: blocked, setItem: blocked, removeItem: blocked });

  await saveSessionToken('demo-2');
  expect(await loadSessionToken()).toBe('demo-2');

  await clearSessionToken();
  expect(await loadSessionToken()).toBeNull();
});
