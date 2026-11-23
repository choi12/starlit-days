// 넓은 화면의 앱 틀 크기를 확인하는 테스트. 웹 휴대폰 틀은 늘 390×844 화면을 창에 맞춰 통째로 줄이고(좁은 창은 틀 없음),
// iOS·Android는 넓은 화면에서 휴대폰 비율(390:844) 상자다
import { phoneBox, phoneScale } from '../src/ui/frame-width';

test('웹 휴대폰 틀은 크고 넓은 창에서 원래 크기이고, 낮은 창에서는 몸체까지 비율대로 줄인다', () => {
  expect(phoneScale({ width: 1440, height: 1000 })).toBe(1);
  // (800 - 2 × 바깥 여백 24) ÷ (844 + 2 × 몸체 12)
  expect(phoneScale({ width: 1280, height: 800 })).toBeCloseTo(752 / 868);
});

test('휴대폰 브라우저처럼 좁은 창은 틀 없이 그린다', () => {
  expect(phoneScale({ width: 390, height: 844 })).toBeNull();
  expect(phoneScale({ width: 599, height: 1000 })).toBeNull();
});

test('iOS·Android 넓은 화면은 폭 480까지의 휴대폰 비율 상자이고, 낮으면 비율을 지키며 줄인다', () => {
  // 태블릿 세로(800×1280dp): 480 × 480·844/390
  expect(phoneBox(800, 1200)).toEqual({ width: 480, height: 1039 });
  // 폴드를 펼친 화면(약 690×830dp): 높이에 맞춰 폭을 줄인다
  const fold = phoneBox(690, 760);
  expect(fold).toEqual({ width: 351, height: 760 });
});

test('휴대폰(폭 600dp 미만)은 큰 폰이나 화면을 작게 쓰는 폰도 상자 없이 화면 전체다', () => {
  expect(phoneBox(599, 900)).toBeNull();
  expect(phoneBox(480, 800)).toBeNull();
  expect(phoneBox(390, 800)).toBeNull();
  expect(phoneBox(600, 900)).not.toBeNull();
});
