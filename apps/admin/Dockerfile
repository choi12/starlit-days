# 관리자 화면의 운영 이미지. 빌드한 정적 파일을 Caddy가 준다. 저장소 루트에서 docker build -f apps/admin/Dockerfile . 로 빌드한다

FROM node:26.13.1-slim AS build
# Node 26에는 Corepack이 없어서 pnpm 공식 이미지의 단독 실행 파일을 가져온다
COPY --from=ghcr.io/pnpm/pnpm:12.18.0 /opt/pnpm /opt/pnpm
RUN ln -s /opt/pnpm/pnpm /usr/local/bin/pnpm
WORKDIR /repo
# 잠금 파일과 워크스페이스 설정이 그대로면 패키지 받기 단계는 캐시를 다시 쓴다
COPY pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm fetch
COPY . .
RUN pnpm install --offline --frozen-lockfile
RUN pnpm --filter starlit-days-admin... build

# 앞단 Caddy(deploy/Caddyfile)가 HTTPS와 /api/*를 맡고, 이 컨테이너는 정적 파일만 준다
FROM caddy:2.11.9
COPY apps/admin/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /repo/apps/admin/build/csp.caddy /etc/caddy/csp.caddy
COPY --from=build /repo/apps/admin/build/client /srv
