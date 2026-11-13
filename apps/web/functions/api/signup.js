// 사전 신청 POST 요청을 받아 D1 signups 테이블에 저장하는 Pages Function
import {
  parseSignup,
  isDemoEmail,
  CONSENT_VERSION,
} from '@starlit-days/shared';

const INSERT_SQL = `INSERT INTO signups
  (email, goal, newsletter_opt_in, newsletter_consent_at, utm_source, utm_medium, utm_campaign, utm_content, consent_version, created_at)
  VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(email) DO NOTHING`;

const json = (data, status = 200) => Response.json(data, { status });

export async function onRequestPost({ request, env }) {
  if (
    !(request.headers.get('content-type') || '').includes('application/json')
  ) {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  let body;
  try {
    body = await request.json();
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }

  const parsed = parseSignup(body);
  if (parsed.bot) return json({ ok: true });
  if (!parsed.ok) return json({ ok: false, error: parsed.error }, 400);
  // 공개 시연 사이트라 실제 주소는 받지 않는다.
  if (!isDemoEmail(parsed.value.email))
    return json({ ok: false, error: 'demo' }, 400);

  const v = parsed.value;
  const now = new Date().toISOString();
  try {
    // 이미 신청한 이메일이면 아무것도 바꾸지 않고, 신청 여부가 드러나지 않게 똑같이 성공으로 답한다.
    await env.DB.prepare(INSERT_SQL)
      .bind(
        v.email,
        v.goal,
        v.newsletter ? 1 : 0,
        v.newsletter ? now : null,
        v.utm_source,
        v.utm_medium,
        v.utm_campaign,
        v.utm_content,
        CONSENT_VERSION,
        now,
      )
      .run();
  } catch (err) {
    console.error('signup insert failed', err);
    return json({ ok: false, error: 'server' }, 500);
  }
  return json({ ok: true });
}
