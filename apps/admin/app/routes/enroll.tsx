// 서버 명령으로 받은 일회용 링크로 관리자 패스키를 등록하는 화면
import {
  type PublicKeyCredentialCreationOptionsJSON,
  startRegistration,
} from '@simplewebauthn/browser';
import { useState } from 'react';
import { Link } from 'react-router';
import { errorMessage, postJson } from '../api';
import type { Route } from './+types/enroll';

// 토큰은 주소의 # 뒤에 있다. 조각은 서버로 가지 않아 접속 기록에 남지 않는다
export function clientLoader() {
  return { token: window.location.hash.slice(1) };
}

export default function Enroll({ loaderData }: Route.ComponentProps) {
  const { token } = loaderData;
  const [state, setState] = useState<'idle' | 'pending' | 'done'>('idle');
  const [error, setError] = useState<string | null>(null);

  async function register() {
    setState('pending');
    setError(null);
    try {
      const optionsJSON =
        await postJson<PublicKeyCredentialCreationOptionsJSON>(
          '/enrollment/options',
          { token },
        );
      const response = await startRegistration({ optionsJSON });
      await postJson('/enrollment', { token, response });
      setState('done');
    } catch (caught) {
      setError(errorMessage(caught));
      setState('idle');
    }
  }

  if (!token) {
    return (
      <main className="auth">
        <h1>패스키 등록</h1>
        <p>
          등록 링크가 올바르지 않습니다. 서버에서 받은 링크 전체를 열어 주세요.
        </p>
      </main>
    );
  }

  if (state === 'done') {
    return (
      <main className="auth">
        <h1>패스키 등록</h1>
        <p>패스키를 등록했습니다.</p>
        <Link to="/login">로그인하기</Link>
      </main>
    );
  }

  return (
    <main className="auth">
      <h1>패스키 등록</h1>
      <p>
        이 기기나 보안 키에 관리자 패스키를 만듭니다. 링크는 한 번만 쓸 수
        있습니다.
      </p>
      <button type="button" onClick={register} disabled={state === 'pending'}>
        {state === 'pending' ? '패스키 확인 중…' : '패스키 등록'}
      </button>
      {error && <p role="alert">{error}</p>}
    </main>
  );
}
