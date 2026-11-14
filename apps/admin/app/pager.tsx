// 목록 아래의 이전·다음 쪽 링크. 지금 주소의 다른 쿼리(기간)는 그대로 둔다
import { Link, useLocation } from 'react-router';

export function Pager({
  page,
  pageSize,
  total,
}: {
  page: number;
  pageSize: number;
  total: number;
}) {
  const { search } = useLocation();
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (pages === 1) return null;

  function linkTo(target: number) {
    const query = new URLSearchParams(search);
    query.set('page', String(target));
    return `?${query}`;
  }

  return (
    <nav className="pager" aria-label="쪽 이동">
      {page > 1 ? (
        <Link to={linkTo(page - 1)} className="button-quiet">
          이전
        </Link>
      ) : (
        <span />
      )}
      <span>
        {page} / {pages}쪽
      </span>
      {page < pages ? (
        <Link to={linkTo(page + 1)} className="button-quiet">
          다음
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
