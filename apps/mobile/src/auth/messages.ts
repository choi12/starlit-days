// api 요청(로그인·체험해 보기 포함)이 실패했을 때 화면에 보일 문구를 고른다
import { ApiError } from './api';
import { googleErrorMessage } from './google';

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 429) {
      return '시도가 너무 많아요. 1분 뒤 다시 해 주세요.';
    }
    return '서버에 문제가 생겼어요. 잠시 뒤 다시 해 주세요.';
  }
  const google = googleErrorMessage(error);
  if (google) return google;
  // fetch는 연결이 안 되면 TypeError를 던지고, 시간이 다 된 요청도 request가 TypeError로 바꿔 던진다
  if (error instanceof TypeError) {
    return '인터넷 연결을 확인하고 다시 해 주세요.';
  }
  return '문제가 생겼어요. 잠시 뒤 다시 해 주세요.';
}

// 「체험해 보기」가 실패했을 때. 서버는 IP 하나에 1시간 10번까지 마을을 만든다(마을이 가득 차면 가장 오래된 마을을 지우고 만든다)
export function demoErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 429)
    return '체험 마을을 여러 번 만들었어요. 1시간 뒤 다시 해 주세요.';
  return errorMessage(error);
}
