// 방 열쇠의 형식. 서버(만들기·경로 검사)와 앱(깊은 주소 검사)이 같이 쓴다

// 방 열쇠는 무작위 12바이트(96비트)를 base64url로 쓴 16자다
export const ROOM_KEY_LENGTH = 16;
export const ROOM_KEY_PATTERN = /^[A-Za-z0-9_-]{16}$/;
