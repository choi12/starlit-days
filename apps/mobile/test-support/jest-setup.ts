// jest가 테스트 파일마다 먼저 읽는 준비 파일. 기기 저장소(AsyncStorage)를 패키지가 주는 메모리 가짜로 바꾼다
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual(
    '@react-native-async-storage/async-storage/jest/async-storage-mock',
  ),
);
