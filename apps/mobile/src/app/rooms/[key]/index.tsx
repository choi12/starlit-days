// 방 열쇠로 여는 이웃 방 화면. 소식의 응원한 이웃이나 방명록 글쓴이의 모습·닉네임을 누르면 열린다
import { useLocalSearchParams } from 'expo-router';
import { keyRoom } from '../../../neighbors/api';
import { RoomUnavailable } from '../../../neighbors/room-unavailable';
import { VisitScreen } from '../../../neighbors/visit-screen';

export default function KeyVisitScreen() {
  const { key } = useLocalSearchParams<{ key: string }>();
  const room = keyRoom(key);
  return room ? <VisitScreen room={room} /> : <RoomUnavailable />;
}
