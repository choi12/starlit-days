// 로그인·가입·체험해 보기·계정 삭제가 실패했을 때 화면에 보일 문구를 고른다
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

// 「체험해 보기」가 실패했을 때. 서버는 IP 하나에 1시간 10번, 전체로 24시간 200개 마을까지 만든다
export function demoErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.status === 429) {
    return error.code === 'demo-busy'
      ? '오늘은 체험해 보는 사람이 많아요. 내일 다시 와 주세요.'
      : '체험 마을을 여러 번 만들었어요. 1시간 뒤 다시 해 주세요.';
  }
  return errorMessage(error);
}
