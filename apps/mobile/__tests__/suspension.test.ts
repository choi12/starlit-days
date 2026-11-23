// 정지가 끝나는 때와 다시 가입할 수 있는 때를 기기 시각으로 읽기 쉽게 쓰는지 확인하는 테스트
import { momentLabel } from '../src/auth/suspension';

const NOW = new Date(2026, 10, 18, 12);

test('올해면 월·일·오전/오후·시·분을 쓰고, 정각이면 분을 뺀다', () => {
  expect(momentLabel(new Date(2026, 11, 18, 17, 38).toISOString(), NOW)).toBe(
    '12월 18일 오후 5시 38분',
  );
  expect(momentLabel(new Date(2026, 0, 2, 0, 0).toISOString(), NOW)).toBe(
    '1월 2일 오전 12시',
  );
  expect(momentLabel(new Date(2026, 5, 9, 12, 5).toISOString(), NOW)).toBe(
    '6월 9일 오후 12시 5분',
  );
});

test('올해가 아니면 앞에 해를 붙인다', () => {
  expect(momentLabel(new Date(2027, 0, 3, 9, 0).toISOString(), NOW)).toBe(
    '2027년 1월 3일 오전 9시',
  );
});
