# 성능 측정 스크립트

운영 규모를 가정한 데이터를 개발 DB와 따로 띄운 MySQL에 넣고 주요 요청의 응답 시간을 잰다. 데이터 규모와 결과는 저장소 루트 README의 「성능 측정」에 있다.

- `seed.mjs` — 마이그레이션만 돌린 빈 DB에 회원 10만 명(계속 쓰는 회원 1만 명)과 그 기록을 넣는다(약 45초). 회원이 한 명이라도 있는 DB(개발 DB 등)면 넣지 않고 멈춘다. 난수 씨앗이 고정이라 다시 넣어도 같은 데이터다.
- `bench.mjs` — 그 DB에 api를 띄워 주요 요청을 서버 안에서(`inject`) 50번씩 부르고 p50·p95와 요청마다 오래 걸린 쿼리(performance_schema 문장 요약)를 보인다. `seed.mjs`로 채운 DB가 아니면 멈춘다. 인자로 파일 경로를 주면 결과를 JSON으로도 남긴다.
- `members.mjs` — 두 스크립트가 같이 쓰는 회원 수, 재는 회원과 관리자, 세션 토큰.

루트 README 「로컬에서 실행하기」의 준비(`pnpm install`, `pnpm -r build`)를 마친 뒤, 저장소 루트에서 성능용 MySQL을 띄우고(`mysql-init/`이 접속기록 데이터베이스를 만든다) 마이그레이션을 돌린 뒤 넣고 잰다.

```sh
docker run -d --name starlit-perf-mysql -p 127.0.0.1:3308:3306 \
  -e MYSQL_ROOT_PASSWORD=<root 비밀번호> -e MYSQL_DATABASE=starlit_days \
  -e MYSQL_USER=starlit -e MYSQL_PASSWORD=starlit \
  -v "$PWD/mysql-init:/docker-entrypoint-initdb.d:ro" mysql:8.4.11
cd apps/api && pnpm build
DB_PORT=3308 pnpm migration:run
DB_PORT=3308 PERF_ROOT_PASSWORD=<root 비밀번호> node --env-file-if-exists=.env scripts/perf/seed.mjs
DB_PORT=3308 PERF_ROOT_PASSWORD=<root 비밀번호> node --env-file-if-exists=.env scripts/perf/bench.mjs
```

로컬 맥의 수치는 운영 RDS와 같지 않다. 같은 맥에서 잰 전후 비교와 쿼리 계획(`EXPLAIN ANALYZE`, 손으로 돌린다)으로 본다.
