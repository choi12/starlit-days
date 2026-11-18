# 앱 웹 체험판의 운영 이미지. 체험판 설정으로 빌드한 웹 파일을 Caddy가 준다. 저장소 루트에서 docker build -f apps/mobile/Dockerfile . 로 빌드한다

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
# 앱이 읽는 공유 패키지(shared, pixel-art)의 dist를 만든다
RUN pnpm --filter "starlit-days-mobile^..." build
# 로그인 화면에 「체험해 보기」를 두고, api는 같은 출처의 /api로 부른다(앞단 Caddy가 /api를 떼고 api로 넘긴다).
# 값은 빌드할 때 번들에 들어간다
ENV EXPO_PUBLIC_DEMO=1 EXPO_PUBLIC_API_URL=/api
RUN cd apps/mobile && pnpm exec expo export --platform web --output-dir /web
RUN node apps/mobile/scripts/precompress.mjs /web

# 앞단 Caddy(deploy/Caddyfile)가 HTTPS와 /api/*를 맡고, 이 컨테이너는 정적 파일만 준다
FROM caddy:2.11.9
COPY apps/mobile/Caddyfile /etc/caddy/Caddyfile
COPY --from=build /web /srv
