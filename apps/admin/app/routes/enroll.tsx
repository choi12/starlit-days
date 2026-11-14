// 서버 명령으로 받은 일회용 링크로 관리자 패스키를 등록하는 화면
import {
  type PublicKeyCredentialCreationOptionsJSON,
  startRegistration,
} from '@simplewebauthn/browser';
import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { errorMessage, postJson } from '../api';

// 등록한 뒤 다시 들어온 사람이 등록 화면에 머물지 않게 로그인으로 가는 길을 늘 둔다
function LoginLink() {
  return (
    <p>
      <Link to="/login">이미 등록했다면 로그인하기</Link>
    </p>
  );
}

export default function Enroll() {
  // 토큰은 주소의 # 뒤에 있다. 조각은 서버로 가지 않아 접속 기록에 남지 않는다.
  // 같은 탭에 새 링크를 붙여 넣으면 # 뒤만 바뀌고 로더가 다시 돌지 않아서, 로더 대신 지금 주소에서 읽는다
  const token = useLocation().hash.slice(1);
  const navigate = useNavigate();
  const [pending, setPending] = useState(false);
  // 새 링크를 붙여 넣으면 앞 링크의 오류는 감춘다
  const [failure, setFailure] = useState<{
    token: string;
    message: string;
  } | null>(null);
  const error = failure?.token === token ? failure.message : null;

  async function register() {
    setPending(true);
    setFailure(null);
    try {
      const optionsJSON =
        await postJson<PublicKeyCredentialCreationOptionsJSON>(
          '/enrollment/options',
          { token },
        );
      const response = await startRegistration({ optionsJSON });
      await postJson('/enrollment', { token, response });
      // 주소를 로그인 화면으로 바꿔 쓴 링크가 뒤로 가기에 남지 않게 한다
      navigate('/login', { replace: true, state: { enrolled: true } });
    } catch (caught) {
      setFailure({ token, message: errorMessage(caught) });
      setPending(false);
    }
  }

  if (!token) {
    return (
      <main className="auth">
        <h1>패스키 등록</h1>
        <p>
          등록 링크가 올바르지 않습니다. 서버에서 받은 링크 전체를 열어 주세요.
        </p>
        <LoginLink />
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
      <button type="button" onClick={register} disabled={pending}>
        {pending ? '패스키 확인 중…' : '패스키 등록'}
      </button>
      {error && <p role="alert">{error}</p>}
      <LoginLink />
    </main>
  );
}
