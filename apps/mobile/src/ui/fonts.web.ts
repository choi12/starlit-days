// 웹 빌드에서 앱 글꼴을 불러온다. expo-font 설정 플러그인은 iOS·Android 빌드에만 글꼴을 넣는다
import { useFonts } from 'expo-font';
import { fonts } from './styles';

export function useAppFonts(): boolean {
  const [loaded, error] = useFonts([
    {
      fontFamily: fonts.body,
      fontDefinitions: [
        {
          path: require('../../assets/fonts/Pretendard-Regular.otf'),
          weight: 400,
        },
        {
          path: require('../../assets/fonts/Pretendard-Bold.otf'),
          weight: 700,
        },
      ],
    },
    {
      fontFamily: fonts.display,
      fontDefinitions: [
        {
          path: require('../../assets/fonts/Cafe24Ssurround.ttf'),
          weight: 700,
        },
      ],
    },
    {
      fontFamily: fonts.pixel,
      fontDefinitions: [
        {
          path: require('../../assets/fonts/Galmuri14.ttf'),
          weight: 400,
        },
      ],
    },
    {
      fontFamily: fonts.pixelSmall,
      fontDefinitions: [
        {
          path: require('../../assets/fonts/Galmuri11.ttf'),
          weight: 400,
        },
      ],
    },
  ]);
  // 글꼴을 받지 못해도 화면은 브라우저 글꼴로 보인다
  return loaded || error !== null;
}
