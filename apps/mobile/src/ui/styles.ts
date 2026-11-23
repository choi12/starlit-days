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
  // 노랑 도트 단추(가운데 할 일 탭) 아래 그림자와 왼쪽 위 빛
  accentShadow: '#c9953f',
  accentShine: '#fff0c4',
  onAccent: '#231a4a',
  primary: '#ffffff',
  onPrimary: '#231a4a',
  outline: 'rgba(255, 255, 255, 0.55)',
  // 도트 캐릭터를 올리는 상자. 중간 밝기라 어두운 머리와 밝은 옷이 모두 보인다(흰 작은 글자는 대비가 모자라 올리지 않는다)
  artBackdrop: '#7a70c2',
  // 하단 탭 바와 고르지 않은 탭의 아이콘·글자(라벤더)
  tabBar: '#1d1650',
  // 떠 있는 하단 탭 판(탭 바 색을 조금 비치게)
  tabBarFloat: 'rgba(29, 22, 80, 0.96)',
  tabOff: '#9b8fe0',
  // 그림 위에 띄우는 상태 표시·버튼 바탕. 탭 바 색을 반투명으로
  overlay: 'rgba(15, 11, 49, 0.82)',
  // 장면 위 알약 버튼을 누르는 동안의 더 짙은 바탕
  overlayPressed: 'rgba(15, 11, 49, 0.95)',
  // 도트 로고 글자와 같은 크림. 그림 위 도트 글자, 방명록 말풍선, 주 버튼에 쓴다
  cream: '#fff4dc',
  // 크림 버튼 아래 그림자
  creamShadow: '#c9b08a',
  // 화면 아래에 떠 있는 판(방명록 쓰는 칸). 밤 바탕보다 밝은 보라
  raised: '#2a2160',
  // 짙은 보라 버튼 아래 그림자
  raisedShadow: '#120c33',
  // 조용한 버튼(닫기·취소·거절)과 쉬는 가운데 할 일 탭. 밤 바탕과 떠 있는 판(raised) 어디에서든 테두리가 보이게
  // 둘보다 밝은 보라에, 밤 바탕과 구별되는 그림자를 둔다
  quiet: '#3b3080',
  quietShadow: '#241b5e',
  danger: '#ff8a80',
  // 가운데 할 일 탭의 남은 수 배지
  badge: '#ff6b8a',
  // 이웃 방에서 친구인 이웃의 「친구」 표시(분홍 바탕)
  friendPink: '#ffb3c7',
  // 할 일 노트: 크림 종이, 짙은 남색 글자와 흐린 글자, 가는 줄, 날짜 마스킹테이프, 스프링 고리
  paper: '#fff8e8',
  ink: '#2a2350',
  inkMuted: '#7a72a8',
  ruled: '#d7def4',
  tape: 'rgba(255, 179, 199, 0.85)',
  ring: '#8a84c4',
  // 끝낸 할 일의 받은 별 이름표 바탕(연한 노랑)
  earned: '#ffe9b3',
  // 아직 끝내지 않은 할 일의 흐린 별(할 일 진행)
  dimStar: '#4a3f8f',
  // 넓은 화면의 앱 틀 바깥(ui/frame.tsx·frame.web.tsx)과 웹 휴대폰 틀의 몸체. 바깥은 밤 바탕보다 어둡고 몸체는 거의 검정이다
  frameOutside: '#0a0722',
  phoneBody: '#050409',
};

// 글꼴 가족 이름. iOS·Android는 app.json의 expo-font가 빌드에 넣고, 웹은 fonts.web.ts가 불러온다
export const fonts = {
  // 굵기 400·700만 넣었다
  body: 'Pretendard',
  // 화면 제목의 도트 글꼴(갈무리11 Bold), 굵기 400 하나. 12px용이라 크기는 12의 배수로만 쓴다.
  // iOS는 PostScript 이름으로 찾고, Android·웹은 app.json·fonts.web.ts에서 같은 이름의 가족으로 넣었다
  title: 'Galmuri11-Bold',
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
    fontFamily: fonts.title,
    fontSize: 24,
    lineHeight: 32,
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
  // 크림 게임 버튼. 아래 테두리가 그림자이고, 누르면(pressed) 그림자만큼 내려앉는다(높이는 그대로)
  button: {
    minHeight: 57,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: colors.cream,
    borderBottomWidth: 5,
    borderBottomColor: colors.creamShadow,
  },
  buttonText: {
    fontFamily: fonts.body,
    fontSize: 16,
    fontWeight: '700',
    color: colors.onPrimary,
  },
  // 보조 버튼. 크림 버튼과 같은 모양에 짙은 보라
  quietButton: {
    minHeight: 57,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    backgroundColor: colors.quiet,
    borderBottomWidth: 5,
    borderBottomColor: colors.quietShadow,
  },
  quietButtonText: {
    fontFamily: fonts.body,
    fontSize: 16,
    fontWeight: '700',
    color: colors.text,
  },
  // 화면 위의 설정·작은 동작 버튼
  smallButton: {
    minHeight: 43,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: colors.quiet,
    borderBottomWidth: 3,
    borderBottomColor: colors.quietShadow,
  },
  smallButtonText: {
    fontFamily: fonts.body,
    fontSize: 14,
    fontWeight: '700',
    color: colors.text,
  },
  // 누르는 동안의 큰 버튼(button·quietButton)과 작은 버튼(smallButton)
  pressed: {
    minHeight: 52,
    marginTop: 5,
    borderBottomWidth: 0,
  },
  smallPressed: {
    minHeight: 40,
    marginTop: 3,
    borderBottomWidth: 0,
  },
  disabled: {
    opacity: 0.4,
  },
  // 꾸미기 화면 미리보기의 내 캐릭터 상자
  artBox: {
    alignItems: 'center',
    paddingVertical: 12,
    borderRadius: 20,
    backgroundColor: colors.artBackdrop,
  },
});
