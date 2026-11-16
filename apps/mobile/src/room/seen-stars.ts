// 「내 방」에서 마지막으로 본 별 수를 기기 저장소(AsyncStorage, 웹은 localStorage)에 회원마다 둔다
import AsyncStorage from '@react-native-async-storage/async-storage';

const key = (userId: number) => `seen-stars:${userId}`;

// 저장한 값이 없거나 읽지 못하면(사이트 데이터를 막은 브라우저 등) null이다
export async function loadSeenStars(userId: number): Promise<number | null> {
  try {
    const value = await AsyncStorage.getItem(key(userId));
    const stars = value === null ? NaN : Number(value);
    return Number.isInteger(stars) && stars >= 0 ? stars : null;
  } catch {
    return null;
  }
}

// 저장하지 못해도 다음에 열 때 별이 다시 떨어질 뿐이라 알리지 않는다
export async function saveSeenStars(
  userId: number,
  stars: number,
): Promise<void> {
  try {
    await AsyncStorage.setItem(key(userId), String(stars));
  } catch {
    // 위와 같다
  }
}

// 계정을 지울 때 그 회원의 값을 지운다
export async function clearSeenStars(userId: number): Promise<void> {
  try {
    await AsyncStorage.removeItem(key(userId));
  } catch {
    // 남아도 지운 회원 번호라 다시 읽히지 않는다
  }
}
