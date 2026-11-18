// 건물 칸으로 여는 이웃 방 화면. 「이웃」 탭 건물에서 이웃 창문을 누르면 열린다
import { useLocalSearchParams } from 'expo-router';
import { VisitScreen } from '../../neighbors/visit-screen';

export default function SlotVisitScreen() {
  const { slot } = useLocalSearchParams<{ slot: string }>();
  return <VisitScreen room={{ slot: Number(slot) }} />;
}
