// 신청 명단. 가린 목록으로 신청이 들어오는지 보고, 요청 메일을 보낸 주소로 한 건을 찾아 열람·소식 수신 끊기·삭제를 처리한다
import {
  CHANNEL_LABELS,
  channelOf,
  GOAL_LABELS,
  type Page,
  type SignupDetail,
  type SignupListRow,
  type SignupResponse,
  type SignupSearchResponse,
} from '@starlit-days/shared';
import { useState } from 'react';
import {
  Form,
  redirect,
  type ShouldRevalidateFunctionArgs,
  useNavigation,
} from 'react-router';
import {
  ApiError,
  deleteRequest,
  errorMessage,
  fetchSignups,
  postJson,
} from '../api';
import { count, dateTime } from '../format';
import { Pager } from '../pager';
import type { Route } from './+types/signups';

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const page = new URL(request.url).searchParams.get('page') ?? '';
  try {
    const list = await fetchSignups(page);
    if (!list) throw redirect('/login');
    return { list, error: null };
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 400) {
      return { list: null, error: errorMessage(caught) };
    }
    throw caught;
  }
}

type ActionResult = {
  signup: SignupDetail | null;
  message: string | null;
  error: string | null;
};

// 찾을 주소는 주소창에 남지 않게 폼 본문으로 보낸다
export async function clientAction({
  request,
}: Route.ClientActionArgs): Promise<ActionResult> {
  const form = await request.formData();
  const intent = form.get('intent');
  const id = String(form.get('id'));
  try {
    if (intent === 'unsubscribe') {
      const { signup } = await postJson<SignupResponse>(
        `/signups/${id}/unsubscribe`,
      );
      return {
        signup,
        message: '소식 수신을 끊었습니다. 소식 동의와 동의 시각을 지웠습니다.',
        error: null,
      };
    }
    if (intent === 'delete') {
      await deleteRequest(`/signups/${id}`);
      return {
        signup: null,
        message: `${id}번 신청을 지웠습니다.`,
        error: null,
      };
    }
    const { signup } = await postJson<SignupSearchResponse>('/signups/search', {
      email: String(form.get('email') ?? ''),
    });
    return {
      signup,
      message: signup ? null : '이 주소로 신청한 기록이 없습니다.',
      error: null,
    };
  } catch (caught) {
    if (caught instanceof ApiError && caught.status === 401) {
      throw redirect('/login');
    }
    if (caught instanceof ApiError && caught.status === 404) {
      return {
        signup: null,
        message: null,
        error: '이미 지워진 신청입니다. 목록을 다시 확인해 주세요.',
      };
    }
    if (caught instanceof ApiError && caught.status < 500) {
      return { signup: null, message: null, error: errorMessage(caught) };
    }
    throw caught;
  }
}

// 찾기는 명단을 바꾸지 않는다. 목록을 다시 부르면 접속기록에 목록 보기가 한 줄 더 남는다
export function shouldRevalidate({
  formData,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  if (formData?.get('intent') === 'search') return false;
  return defaultShouldRevalidate;
}

export default function Signups({
  loaderData,
  actionData,
}: Route.ComponentProps) {
  const { list, error } = loaderData;
  return (
    <main className="page">
      <h1>신청 명단</h1>
      <SearchSection result={actionData} />
      {error ? (
        <p role="alert" className="error">
          {error}
        </p>
      ) : (
        list && <ListSection list={list} />
      )}
    </main>
  );
}

function SearchSection({ result }: { result: ActionResult | undefined }) {
  const busy = useNavigation().state === 'submitting';
  return (
    <section aria-labelledby="search-title">
      <h2 id="search-title">주소로 찾기</h2>
      <p className="note">
        신청자가 열람·삭제·소식 수신 거부를 요청하면 요청 메일을 보낸 주소로
        찾습니다(처리방침 10번). 입력한 주소는 접속기록에 남기지 않고 찾은 신청
        번호만 남깁니다.
      </p>
      <Form method="post" className="search">
        <input type="hidden" name="intent" value="search" />
        <label className="field">
          이메일 주소
          <input
            type="email"
            name="email"
            required
            maxLength={254}
            autoComplete="off"
          />
        </label>
        <button type="submit" disabled={busy}>
          찾기
        </button>
      </Form>
      {result?.error && (
        <p role="alert" className="error">
          {result.error}
        </p>
      )}
      <p className="status" role="status">
        {result?.message}
      </p>
      {result?.signup && (
        <SignupCard signup={result.signup} key={result.signup.id} />
      )}
    </section>
  );
}

function SignupCard({ signup }: { signup: SignupDetail }) {
  const [confirming, setConfirming] = useState(false);
  const busy = useNavigation().state === 'submitting';
  const consentAt = signup.newsletterConsentAt;

  return (
    <div className="signup-card">
      <dl className="details">
        <dt>번호</dt>
        <dd>{signup.id}</dd>
        <dt>이메일</dt>
        <dd>{signup.email}</dd>
        <dt>신청 시각</dt>
        <dd>{dateTime.format(new Date(signup.createdAt))}</dd>
        <dt>관심 목표</dt>
        <dd>{signup.goal ? GOAL_LABELS[signup.goal] : '고르지 않음'}</dd>
        <dt>개발 소식</dt>
        <dd>
          {signup.newsletterOptIn && consentAt
            ? `받음(${dateTime.format(new Date(consentAt))} 동의)`
            : '받지 않음'}
        </dd>
        <dt>유입 경로</dt>
        <dd>
          {CHANNEL_LABELS[channelOf(signup.utmSource)]}
          <UtmValues signup={signup} />
        </dd>
        <dt>동의문 판</dt>
        <dd>{signup.consentVersion}</dd>
      </dl>
      <div className="actions">
        {signup.newsletterOptIn && (
          <Form method="post">
            <input type="hidden" name="intent" value="unsubscribe" />
            <input type="hidden" name="id" value={signup.id} />
            <button type="submit" className="button-quiet" disabled={busy}>
              소식 수신 끊기
            </button>
          </Form>
        )}
        {confirming ? (
          <Form method="post" className="confirm">
            <p>이 신청을 지우면 되돌릴 수 없습니다. 지울까요?</p>
            <input type="hidden" name="intent" value="delete" />
            <input type="hidden" name="id" value={signup.id} />
            <button type="submit" className="button-danger" disabled={busy}>
              지우기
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
            신청 삭제
          </button>
        )}
      </div>
    </div>
  );
}

// 신청할 때 받은 UTM 값을 그대로 보여 준다
function UtmValues({ signup }: { signup: SignupDetail }) {
  const values = [
    ['utm_source', signup.utmSource],
    ['utm_medium', signup.utmMedium],
    ['utm_campaign', signup.utmCampaign],
    ['utm_content', signup.utmContent],
  ].filter(([, value]) => value);
  if (values.length === 0) return null;
  return (
    <span className="utm">
      {values.map(([name, value]) => (
        <code key={name}>
          {name}={value}
        </code>
      ))}
    </span>
  );
}

function ListSection({ list }: { list: Page<SignupListRow> }) {
  return (
    <section aria-labelledby="list-title">
      <h2 id="list-title">
        최근 신청{' '}
        <span className="caption">
          모두 {count.format(list.total)}건 · 한국 시간
        </span>
      </h2>
      {list.rows.length === 0 ? (
        <p className="note">아직 신청이 없습니다.</p>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th scope="col">번호</th>
                <th scope="col" className="text">
                  신청 시각
                </th>
                <th scope="col" className="text">
                  이메일(가림)
                </th>
                <th scope="col" className="text">
                  채널
                </th>
                <th scope="col" className="text">
                  개발 소식
                </th>
                <th scope="col" className="text">
                  동의문 판
                </th>
              </tr>
            </thead>
            <tbody>
              {list.rows.map((row) => (
                <tr key={row.id}>
                  <th scope="row">{row.id}</th>
                  <td className="text">
                    {dateTime.format(new Date(row.createdAt))}
                  </td>
                  <td className="text">{row.maskedEmail}</td>
                  <td className="text">
                    {CHANNEL_LABELS[channelOf(row.utmSource)]}
                  </td>
                  <td className="text">{row.newsletterOptIn ? '받음' : '–'}</td>
                  <td className="text">{row.consentVersion}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="note">
        신청이 들어오는지 보는 목록이라 주소를 가립니다. 목록을 볼 때마다 화면에
        보인 신청 번호가 접속기록에 남습니다.
      </p>
      <Pager page={list.page} pageSize={list.pageSize} total={list.total} />
    </section>
  );
}
