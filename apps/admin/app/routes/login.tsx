// 패스키 로그인 화면. 이름을 묻지 않고 브라우저가 이 사이트의 패스키를 고르게 한다
import {
  type PublicKeyCredentialRequestOptionsJSON,
  startAuthentication,
} from '@simplewebauthn/browser';
import { useState } from 'react';
import { redirect, useLocation, useNavigate } from 'react-router';
import { errorMessage, fetchMe, postJson } from '../api';

// 이미 로그인했으면 첫 화면으로 보낸다
export async function clientLoader() {
  if (await fetchMe()) throw redirect('/');
  return null;
}

export default function Login() {
  const navigate = useNavigate();
  // 등록 화면이 등록을 마치고 보낸 경우
  const enrolled = (useLocation().state as { enrolled?: boolean } | null)
    ?.enrolled;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function signIn() {
    setPending(true);
    setError(null);
    try {
      const optionsJSON =
        await postJson<PublicKeyCredentialRequestOptionsJSON>('/login/options');
      const response = await startAuthentication({ optionsJSON });
      await postJson('/login', { response });
      navigate('/', { replace: true });
    } catch (caught) {
      setError(errorMessage(caught));
      setPending(false);
    }
  }

  return (
    <main className="auth">
      <h1>Starlit Days 관리자</h1>
      {enrolled && (
        <p>
          패스키를 등록했습니다. 다음부터는 이 화면에서 그 패스키로
          로그인합니다.
        </p>
      )}
      <button type="button" onClick={signIn} disabled={pending}>
        {pending ? '패스키 확인 중…' : '패스키로 로그인'}
      </button>
      {error && <p role="alert">{error}</p>}
    </main>
  );
}
