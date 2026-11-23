// 테스트마다 그린 화면을 지우고 가짜 fetch를 되돌린다. vitest 전역을 켜지 않아 Testing Library가 스스로 지우지 않는다
import { cleanup } from '@testing-library/react';
import { afterEach, vi } from 'vitest';

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
