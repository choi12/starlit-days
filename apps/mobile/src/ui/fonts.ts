// 앱 글꼴을 쓸 준비가 됐는지 알려 준다. iOS·Android는 app.json의 expo-font가 빌드에 넣어서 바로 쓸 수 있다
export function useAppFonts(): boolean {
  return true;
}
