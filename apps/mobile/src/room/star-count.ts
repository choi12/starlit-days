// 보유 별을 화면에 보일 글자로 만든다. 상태 알약은 큰 수를 K·M으로 줄이고, 화면 읽기 이름은 정확한 수로 읽는다

// 화면 읽기 프로그램이 읽을 보유 별. 별을 쓴 뒤 그 별을 준 체크를 취소하면 마이너스다(화면에는 「-3」으로 보인다)
export function balanceLabel(balance: number): string {
  return balance < 0
    ? `보유 별 마이너스 ${-balance}개`
    : `보유 별 ${balance}개`;
}

// 상태 알약의 보유 별. 1,000부터 K, 100만부터 M으로 줄이고, 10 아래면 소수 한 자리까지 둔다(1.2K).
// 소수는 버려서 가진 별보다 많아 보이지 않게 하고, 끝이 .0이면 뗀다(1K). 마이너스도 같은 꼴이다(-1.2K)
export function shortCount(count: number): string {
  const size = Math.abs(count);
  if (size < 1000) return String(count);
  const [unit, base] = size < 1_000_000 ? ['K', 1000] : ['M', 1_000_000];
  // 정수끼리 나눠 소수 계산의 오차 없이 버린다
  const tenths = Math.floor((size * 10) / base);
  const shown =
    tenths < 100 ? String(tenths / 10) : String(Math.floor(tenths / 10));
  return `${count < 0 ? '-' : ''}${shown}${unit}`;
}
