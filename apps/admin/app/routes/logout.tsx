// 로그아웃 요청만 받는 경로. 서버 세션을 끝내고 로그인 화면으로 보낸다
import { redirect } from 'react-router';
import { postJson } from '../api';

export async function clientAction() {
  await postJson('/logout');
  return redirect('/login');
}

// 주소로 바로 들어오면 첫 화면으로 보낸다
export function clientLoader() {
  return redirect('/');
}
