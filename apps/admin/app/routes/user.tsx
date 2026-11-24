// 회원 한 명. 정보·정지 기록·받은 신고 수를 보고, 7일·30일 정지, 정지 풀기, 계정 삭제를 한다
import {
  REPORT_REASON_LABELS,
  REPORT_REASONS,
  type ReportReason,
  type UserDetail,
} from '@starlit-days/shared';
import { useState } from 'react';
import { Form, Link, redirect, useNavigation } from 'react-router';
import { ApiError, errorMessage, fetchUser, postJson } from '../api';
import { dateTime } from '../format';
import type { Route } from './+types/user';

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  try {
    const user = await fetchUser(params.id);
    if (!user) throw redirect('/login');
    return { user, error: null };
  } catch (caught) {
    if (
      caught instanceof ApiError &&
      (caught.status === 404 || caught.status === 400)
    ) {
      return {
        user: null,
        error: '없는 회원입니다. 이미 탈퇴했거나 지웠습니다.',
      };
    }
    throw caught;
  }
}

// deleted는 계정을 지웠다는 것이다. 그 뒤 다시 부른 회원 정보는 404라, 화면은 「없는 회원」 대신 지웠다는 안내를 보인다
type ActionResult = {
  message: string | null;
  error: string | null;
  deleted?: boolean;
};

export async function clientAction({
  params,
  request,
}: Route.ClientActionArgs): Promise<ActionResult> {
  const form = await request.formData();
  const intent = form.get('intent');
  const reason = form.get('reason');
  try {
    if (intent === 'suspend') {
      const days = Number(form.get('days'));
      await postJson(`/users/${params.id}/suspensions`, { days, reason });
      return { message: `${days}일 정지했습니다.`, error: null };
    }
    if (intent === 'lift') {
      await postJson(`/users/${params.id}/suspensions/lift`);
      return { message: '정지를 풀었습니다.', error: null };
    }
    if (intent === 'delete') {
      await postJson(`/users/${params.id}/delete`, { reason });
      return { message: null, error: null, deleted: true };
    }
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 401) {
      throw redirect('/login');
    }
    if (caught instanceof ApiError && caught.status === 404) {
      return {
        message: null,
        error: '없는 회원입니다. 이미 탈퇴했거나 지웠습니다.',
      };
    }
    if (caught instanceof ApiError && caught.status < 500) {
      return { message: null, error: errorMessage(caught) };
    }
    throw caught;
  }
  throw new Error(`모르는 조치: ${String(intent)}`);
}

export default function User({
  loaderData,
  actionData,
  params,
}: Route.ComponentProps) {
  const { user, error } = loaderData;
  return (
    <main className="page">
      <p className="back">
        <Link to="/users">회원 목록</Link>
      </p>
      <h1>{user ? `${user.id}번 회원` : '회원'}</h1>
      {actionData?.deleted ? (
        <p className="status" role="status">
          {params.id}번 회원의 계정을 지웠습니다.
        </p>
      ) : error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : (
        user && <UserSection user={user} result={actionData} />
      )}
    </main>
  );
}

// 정지 기록 한 줄의 결과. 일찍 풀었으면 푼 때와 관리자
function suspensionEnd(row: UserDetail['suspensions'][number]): string {
  if (row.liftedAt) {
    return `${dateTime.format(new Date(row.liftedAt))} 풀림(${row.liftedBy})`;
  }
  const end = dateTime.format(new Date(row.endsAt));
  return new Date(row.endsAt) > new Date() ? `${end}까지` : `${end} 끝남`;
}

function UserSection({
  user,
  result,
}: {
  user: UserDetail;
  result: ActionResult | undefined;
}) {
  return (
    <section aria-label="회원 정보">
      <dl className="details">
        <dt>닉네임</dt>
        <dd>
          {user.nickname ??
            (user.nicknameRemoved ? '없음(신고 처리로 지움)' : '없음')}
        </dd>
        <dt>가입 시각</dt>
        <dd>{dateTime.format(new Date(user.createdAt))}</dd>
        <dt>마지막 로그인</dt>
        <dd>{dateTime.format(new Date(user.lastLoginAt))}</dd>
        <dt>이용 규칙</dt>
        <dd>{user.rulesVersion ?? '동의하지 않음'}</dd>
        <dt>받은 신고</dt>
        <dd>
          모두 {user.reports.total}건 · 처리할 것 {user.reports.open}건
        </dd>
        <dt>지금 정지</dt>
        <dd>
          {user.suspendedUntil
            ? `${dateTime.format(new Date(user.suspendedUntil))}까지`
            : '없음'}
        </dd>
      </dl>
      {result?.error && (
        <p role="alert" className="error">
          {result.error}
        </p>
      )}
      <p className="status" role="status">
        {result?.message}
      </p>
      {user.suspendedUntil ? <LiftForm /> : <SuspendForm />}
      <SuspensionHistory user={user} />
      <DeleteForm />
      <p className="note">
        이 화면을 열거나 조치할 때마다 회원 번호가 접속기록에 남습니다.
      </p>
    </section>
  );
}

// 신고 사유와 같은 이용 규칙 금지 행동 7개
function ReasonSelect({ id }: { id: string }) {
  return (
    <label className="field" htmlFor={id}>
      어긴 규칙
      <select id={id} name="reason" required defaultValue="">
        <option value="" disabled>
          고르기
        </option>
        {REPORT_REASONS.map((reason: ReportReason) => (
          <option key={reason} value={reason}>
            {REPORT_REASON_LABELS[reason]}
          </option>
        ))}
      </select>
    </label>
  );
}

function SuspendForm() {
  const busy = useNavigation().state === 'submitting';
  return (
    <Form method="post" className="member-action">
      <input type="hidden" name="intent" value="suspend" />
      <fieldset>
        <legend>정지</legend>
        <label className="check">
          <input type="radio" name="days" value="7" defaultChecked />
          7일
        </label>
        <label className="check">
          <input type="radio" name="days" value="30" />
          30일
        </label>
      </fieldset>
      <ReasonSelect id="suspend-reason" />
      <p className="note">
        정지하면 회원은 끝나는 때까지 앱을 쓰지 못하고 정지 화면(끝나는 때·어긴
        규칙·문의 메일)만 봅니다. 로그아웃과 계정 삭제는 할 수 있고, 정지 중에
        탈퇴하면 정지가 끝날 때까지 같은 구글 계정으로 다시 가입할 수 없습니다.
      </p>
      <button type="submit" disabled={busy}>
        정지하기
      </button>
    </Form>
  );
}

function LiftForm() {
  const busy = useNavigation().state === 'submitting';
  return (
    <Form method="post" className="member-action">
      <input type="hidden" name="intent" value="lift" />
      <p className="note">
        정지를 풀면 회원은 다음에 앱을 열 때 바로 쓸 수 있습니다.
      </p>
      <button type="submit" className="button-quiet" disabled={busy}>
        정지 풀기
      </button>
    </Form>
  );
}

function SuspensionHistory({ user }: { user: UserDetail }) {
  if (user.suspensions.length === 0) return null;
  return (
    <div className="member-action">
      <h2>정지 기록</h2>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th scope="col" className="text">
                시작
              </th>
              <th scope="col" className="text">
                끝
              </th>
              <th scope="col" className="text">
                어긴 규칙
              </th>
              <th scope="col" className="text">
                정지한 관리자
              </th>
            </tr>
          </thead>
          <tbody>
            {user.suspensions.map((row) => (
              <tr key={row.id}>
                <td className="text">
                  {dateTime.format(new Date(row.startsAt))}
                </td>
                <td className="text">{suspensionEnd(row)}</td>
                <td className="text">{REPORT_REASON_LABELS[row.reason]}</td>
                <td className="text">{row.createdBy}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function DeleteForm() {
  const [confirming, setConfirming] = useState(false);
  const busy = useNavigation().state === 'submitting';
  return (
    <div className="member-action">
      {confirming ? (
        <Form method="post" className="confirm">
          <input type="hidden" name="intent" value="delete" />
          <p>
            계정을 지우면 되돌릴 수 없고, 1년 동안 같은 구글 계정으로 다시
            가입할 수 없습니다. 이 회원이 신고당한 기록과 정지 기록은 1년 뒤에
            지웁니다.
          </p>
          <ReasonSelect id="delete-reason" />
          <button type="submit" className="button-danger" disabled={busy}>
            계정 지우기
          </button>
          <button
            type="button"
            className="button-quiet"
            onClick={() => setConfirming(false)}
          >
            취소
          </button>
        </Form>
      ) : (
        <button
          type="button"
          className="button-quiet"
          onClick={() => setConfirming(true)}
        >
          계정 삭제
        </button>
      )}
    </div>
  );
}
