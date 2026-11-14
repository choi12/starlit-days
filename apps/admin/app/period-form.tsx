// 한국 시간 날짜로 기간을 고르는 폼. GET이라 기간이 주소의 쿼리에 남는다
import { Form, Link } from 'react-router';

export function PeriodForm({
  from,
  to,
  resetTo,
}: {
  from: string;
  to: string;
  // 「전체 기간」이 가는 주소(쿼리 없는 이 화면)
  resetTo: string;
}) {
  return (
    <Form method="get" className="period" key={`${from}~${to}`}>
      <label>
        시작 날짜
        <input type="date" name="from" defaultValue={from} />
      </label>
      <span aria-hidden="true">~</span>
      <label>
        끝 날짜
        <input type="date" name="to" defaultValue={to} />
      </label>
      <button type="submit">보기</button>
      <Link to={resetTo} className="button-quiet">
        전체 기간
      </Link>
    </Form>
  );
}

export function periodLabel(from: string, to: string): string {
  return from || to ? `${from || '처음'} ~ ${to || '지금'}` : '전체 기간';
}
