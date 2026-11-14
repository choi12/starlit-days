// 로그인·가입·계정 삭제가 실패했을 때 화면에 보일 문구를 고른다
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
  // fetch는 연결이 안 되면 TypeError를 던진다
  if (error instanceof TypeError) {
    return '인터넷 연결을 확인하고 다시 해 주세요.';
  }
  return '문제가 생겼어요. 잠시 뒤 다시 해 주세요.';
}
