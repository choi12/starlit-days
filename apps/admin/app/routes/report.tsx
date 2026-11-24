// 신고 한 건. 신고할 때의 닉네임·글 사본과 지금 상태, 신고당한 회원이 받은 신고 수를 보고 글·닉네임을 지우거나 조치 없이 닫는다.
// 정지·계정 삭제는 신고당한 회원 번호를 눌러 회원 화면에서 한다
import {
  REPORT_REASON_LABELS,
  REPORT_REASONS,
  type ReportCloseResponse,
  type ReportDetail,
  type ReportReason,
  RULES,
} from '@starlit-days/shared';
import { Form, Link, redirect, useNavigation } from 'react-router';
import { ApiError, errorMessage, fetchReport, postJson } from '../api';
import { dateTime } from '../format';
import { memberLabel, outcomeLabel, SOURCE_LABELS } from '../report-labels';
import type { Route } from './+types/report';

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  try {
    const report = await fetchReport(params.id);
    if (!report) throw redirect('/login');
    return { report, error: null };
  } catch (caught) {
    if (
      caught instanceof ApiError &&
      (caught.status === 404 || caught.status === 400)
    ) {
      return { report: null, error: '없는 신고입니다.' };
    }
    throw caught;
  }
}

type ActionResult = { message: string | null; error: string | null };

export async function clientAction({
  params,
  request,
}: Route.ClientActionArgs): Promise<ActionResult> {
  const form = await request.formData();
  const nickname = form.get('removeNickname');
  try {
    const { closedIds } = await postJson<ReportCloseResponse>(
      `/reports/${params.id}/close`,
      {
        removeBody: form.get('removeBody') === 'on',
        removeNickname: typeof nickname === 'string' ? nickname : null,
      },
    );
    const others = closedIds.filter((id) => String(id) !== params.id);
    return {
      message:
        others.length > 0
          ? `처리했습니다. 같은 대상의 신고 ${others.join(', ')}번도 함께 닫았습니다.`
          : '처리했습니다.',
      error: null,
    };
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 401) {
      throw redirect('/login');
    }
    if (caught instanceof ApiError && caught.status === 404) {
      return { message: null, error: '없는 신고입니다.' };
    }
    if (caught instanceof ApiError && caught.status < 500) {
      return { message: null, error: errorMessage(caught) };
    }
    throw caught;
  }
}

export default function Report({
  loaderData,
  actionData,
}: Route.ComponentProps) {
  const { report, error } = loaderData;
  return (
    <main className="page">
      <p className="back">
        <Link to="/reports">신고 목록</Link>
      </p>
      <h1>{report ? `${report.id}번 신고` : '신고'}</h1>
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : (
        report && <ReportSection report={report} result={actionData} />
      )}
    </main>
  );
}

// 사유와 그 사유에 해당하는 이용 규칙의 금지 행동
function reasonText(reason: ReportReason): string {
  const rule = RULES.sections[0].items[REPORT_REASONS.indexOf(reason)];
  return `${REPORT_REASON_LABELS[reason]} — ${rule}`;
}

const ENTRY_LABELS = {
  present: '그대로 있음',
  removed: '지워짐',
  gone: '사라짐(30일이 지났거나 방 주인·쓴 사람이 탈퇴)',
};

function ReportSection({
  report,
  result,
}: {
  report: ReportDetail;
  result: ActionResult | undefined;
}) {
  const { current, history } = report;
  return (
    <section aria-label="신고 내용">
      <dl className="details">
        <dt>받은 시각</dt>
        <dd>{dateTime.format(new Date(report.createdAt))}</dd>
        <dt>대상</dt>
        <dd>{SOURCE_LABELS[report.source]}</dd>
        <dt>사유</dt>
        <dd>{reasonText(report.reason)}</dd>
        <dt>신고한 회원</dt>
        <dd>{memberLabel(report.reporterId)}</dd>
        <dt>신고당한 회원</dt>
        <dd>
          {current.member && report.reportedId !== null ? (
            <Link to={`/users/${report.reportedId}`}>
              {report.reportedId} (정지·계정 삭제)
            </Link>
          ) : (
            memberLabel(report.reportedId)
          )}
        </dd>
        <dt>신고 때 닉네임</dt>
        <dd>{report.nickname ?? '없음'}</dd>
        {report.source === 'guestbook' && (
          <>
            <dt>신고 때 글</dt>
            <dd>{report.body}</dd>
          </>
        )}
        <dt>지금 닉네임</dt>
        <dd>{current.member ? (current.nickname ?? '없음') : '탈퇴'}</dd>
        {current.entry && (
          <>
            <dt>지금 글</dt>
            <dd>{ENTRY_LABELS[current.entry]}</dd>
          </>
        )}
        <dt>받은 신고</dt>
        <dd>
          {history
            ? `모두 ${history.total}건 · 처리할 것 ${history.open}건 · 지운 조치 ${history.removed}건`
            : '–'}
        </dd>
        {report.closedAt && (
          <>
            <dt>처리 시각</dt>
            <dd>{dateTime.format(new Date(report.closedAt))}</dd>
            <dt>처리</dt>
            <dd>{outcomeLabel(report)}</dd>
            <dt>처리한 관리자</dt>
            <dd>{report.closedBy}</dd>
          </>
        )}
      </dl>
      {result?.error && (
        <p role="alert" className="error">
          {result.error}
        </p>
      )}
      <p className="status" role="status">
        {result?.message}
      </p>
      {!report.closedAt && <CloseForm report={report} />}
      <p className="note">
        이 화면을 열 때마다 신고한·신고당한 회원 번호가 접속기록에 남습니다.
      </p>
    </section>
  );
}

function CloseForm({ report }: { report: ReportDetail }) {
  const busy = useNavigation().state === 'submitting';
  const { current } = report;
  const nickname = current.member ? current.nickname : null;
  return (
    <Form method="post" className="close-form">
      <fieldset>
        <legend>처리</legend>
        {current.entry === 'present' && (
          <label className="check">
            <input type="checkbox" name="removeBody" />글 지우기
          </label>
        )}
        {nickname !== null && (
          <label className="check">
            <input type="checkbox" name="removeNickname" value={nickname} />
            닉네임 “{nickname}” 지우기
          </label>
        )}
      </fieldset>
      <p className="note">
        아무것도 고르지 않으면 조치 없이 닫습니다. 지우면 같은 대상의 처리할
        신고도 함께 닫고, 지운 글과 닉네임은 되돌릴 수 없습니다. 닉네임을 지우면
        회원은 다음에 앱을 열 때 안내를 보고 새 닉네임을 짓습니다.
      </p>
      <button type="submit" disabled={busy}>
        처리하기
      </button>
    </Form>
  );
}
