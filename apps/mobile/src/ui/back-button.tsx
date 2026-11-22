// 쌓인 화면 왼쪽 위의 뒤로가기 꺾쇠. 일반 앱처럼 제목 위에 두고, 돌아갈 화면이 없으면(깊은 주소로 연 화면) 첫 탭으로 간다
import { backIcon } from '@starlit-days/pixel-art';
import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { PixelArt } from './pixel-art';
import { colors } from './styles';

const ICON = backIcon(colors.text);

type Props = {
  // 돌아가기 전에 할 일이 있으면 넘긴다(기본은 router.back)
  onPress?: () => void;
  // 그림 위에 띄울 때(이웃 방) 바탕을 깐다
  overlay?: boolean;
};

export function goBack() {
  if (router.canGoBack()) router.back();
  else router.replace('/');
}

export function BackButton({ onPress = goBack, overlay = false }: Props) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="돌아가기"
      onPress={onPress}
      hitSlop={8}
      style={({ pressed }) => [
        local.button,
        overlay && local.overlay,
        pressed && local.pressed,
      ]}
    >
      <PixelArt grid={ICON} cell={2} />
    </Pressable>
  );
}

const local = StyleSheet.create({
  // 꺾쇠가 본문 왼쪽 선과 맞게 왼쪽으로 당긴다
  button: {
    width: 44,
    height: 44,
    marginLeft: -14,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    borderRadius: 12,
  },
  overlay: {
    marginLeft: 0,
    backgroundColor: colors.overlay,
  },
  pressed: {
    opacity: 0.6,
  },
});
