// 되돌릴 수 없는 일 앞에 띄우는 확인 창(웹). react-native-web의 Alert.alert는 아무것도 하지 않아서 브라우저 확인 창을 쓴다.
// 브라우저 확인 창은 버튼 이름을 바꿀 수 없어(확인·취소) 확인 버튼 이름은 받지 않는다
export function confirm(title: string, message: string): Promise<boolean> {
  return Promise.resolve(window.confirm(`${title}\n${message}`));
}
