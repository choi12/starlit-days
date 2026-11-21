// 앱 화면이 함께 쓰는 밤 바탕 색·글꼴·모양. 색은 역할 이름으로 둬서 밝은 모드를 나중에 더하기 쉽게 한다
import { StyleSheet } from 'react-native';

// 사이트(apps/web/public/styles.css)의 밤 남보라와 창문 불빛 색에서 가져왔다
export const colors = {
  background: '#150f3a',
  surface: 'rgba(255, 255, 255, 0.09)',
  text: '#ffffff',
  muted: '#c4bce8',
  // 창문 불빛 노랑. 체크·진행처럼 켜진 상태와 이웃 방의 응원 버튼에 쓴다
  accent: '#ffd27a',
  onAccent: '#231a4a',
  primary: '#ffffff',
  onPrimary: '#231a4a',
  outline: 'rgba(255, 255, 255, 0.55)',
  // 도트 캐릭터를 올리는 상자. 중간 밝기라 어두운 머리와 밝은 옷이 모두 보인다(흰 작은 글자는 대비가 모자라 올리지 않는다)
  artBackdrop: '#7a70c2',
  // 하단 탭 바. 사이트 앱 화면 시안의 탭 바(rgba(8, 6, 40, 0.5))를 밤 바탕 위에 섞은 색이다
  tabBar: '#0f0b31',
  // 그림 위에 띄우는 상태 표시·버튼 바탕. 탭 바 색을 반투명으로
  overlay: 'rgba(15, 11, 49, 0.82)',
  // 도트 로고 글자와 같은 크림. 그림 위 도트 글자와 방명록 말풍선에 쓴다
  cream: '#fff4dc',
  // 화면 아래에 떠 있는 판(방명록 쓰는 칸). 밤 바탕보다 밝은 보라
  raised: '#2a2160',
  danger: '#ff8a80',
  // 넓은 화면의 앱 틀 바깥(ui/frame.tsx·frame.web.tsx)과 웹 휴대폰 틀의 몸체. 바깥은 밤 바탕보다 어둡고 몸체는 거의 검정이다
  frameOutside: '#0a0722',
  phoneBody: '#050409',
};

// 글꼴 가족 이름. iOS·Android는 app.json의 expo-font가 빌드에 넣고, 웹은 fonts.web.ts가 불러온다
export const fonts = {
  // 굵기 400·700만 넣었다
  body: 'Pretendard',
  // 굵기 700 하나. 「」 같은 빠진 글자가 있어 정해진 문구의 제목에만 쓰고 사용자가 쓴 글에는 쓰지 않는다
  display: 'Cafe24 Ssurround',
  // 도트 글꼴, 굵기 400 하나. 15px용이라 크기는 15의 배수로만 쓴다(정수 배율 화면에서 칸이 또렷하다)
  pixel: 'Galmuri14',
  // 작은 도트 글꼴, 굵기 400 하나. 12px용이라 크기는 12의 배수로만 쓴다(펫 말풍선)
  pixelSmall: 'Galmuri11',
};

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    justifyContent: 'center',
    gap: 16,
    padding: 24,
    backgroundColor: colors.background,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 28,
    lineHeight: 36,
    color: colors.text,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 16,
    lineHeight: 24,
    color: colors.text,
  },
  note: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.muted,
  },
  error: {
    fontFamily: fonts.body,
    fontSize: 14,
    lineHeight: 20,
    color: colors.danger,
  },
  button: {
    minHeight: 52,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: colors.primary,
  },
  buttonText: {
    fontFamily: fonts.body,
    fontSize: 16,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  quietButton: {
    minHeight: 52,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    borderWidth: 2,
    borderColor: colors.outline,
    backgroundColor: colors.surface,
  },
  quietButtonText: {
    fontFamily: fonts.body,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  // 화면 위의 설정·작은 동작 버튼
  smallButton: {
    minHeight: 40,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.outline,
    backgroundColor: colors.surface,
  },
  smallButtonText: {
    fontFamily: fonts.body,
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  disabled: {
    opacity: 0.4,
  },
  // 미리보기·홈의 내 캐릭터 상자
  artBox: {
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: colors.artBackdrop,
  },
});
