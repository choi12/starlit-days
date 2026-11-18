// 설정과 정지 화면이 같이 쓰는 문의 메일 열기와 계정 삭제(확인 창 → 삭제), 그 진행·오류 상태
import { useState } from 'react';
import { Linking } from 'react-native';
import { CONTACT_EMAIL } from '../config';
import { confirm } from '../ui/confirm';
import { isUnauthenticated } from './api';
import { useAuth } from './auth-context';
import { errorMessage } from './messages';

// deleteMessage는 계정 삭제 확인 창의 설명이다(정지 중이면 다시 가입을 막는다는 말을 더한다)
export function useAccountActions(deleteMessage: string) {
  const { deleteAccount } = useAuth();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // 메일 앱이 없으면 주소를 알려 준다
  async function contact() {
    setError(null);
    try {
      await Linking.openURL(`mailto:${CONTACT_EMAIL}`);
    } catch {
      setError(`메일 앱을 열지 못했어요. ${CONTACT_EMAIL} 주소로 보내 주세요.`);
    }
  }

  // 지우면 로그인 화면으로 바뀌어 이 화면이 사라진다
  async function remove() {
    if (!(await confirm('계정을 지울까요?', deleteMessage, '지우기'))) return;
    setBusy(true);
    setError(null);
    try {
      await deleteAccount();
    } catch (caught) {
      if (!isUnauthenticated(caught)) setError(errorMessage(caught));
      setBusy(false);
    }
  }

  return { error, busy, contact, remove };
}
