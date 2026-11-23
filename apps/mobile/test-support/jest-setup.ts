// jest가 테스트 파일마다 먼저 읽는 준비 파일. 기기 저장소(AsyncStorage)를 패키지가 주는 메모리 가짜로 바꾸고,
// TanStack Query가 화면에 바뀐 데이터를 알리는 때를 setTimeout 대신 마이크로태스크로 바꾼다
import { notifyManager } from '@tanstack/react-query';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual(
    '@react-native-async-storage/async-storage/jest/async-storage-mock',
  ),
);

// 기본(setTimeout 0)은 가짜 타이머를 쓰는 테스트에서 시간을 돌리기 전까지 화면이 바뀌지 않는다. Promise는 가짜 타이머가 바꾸지 않는다
// (@tanstack/query-core notifyManager의 setScheduler)
notifyManager.setScheduler((callback) => {
  void Promise.resolve().then(callback);
});
