# api 서버의 운영 이미지. 저장소 루트에서 docker build -f apps/api/Dockerfile . 로 빌드한다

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
RUN pnpm --filter starlit-days-api... build
# 운영 의존성과 빌드 결과만 /prod/api로 추린다. 오프라인이라 fetch가 공급망 정책을 검사하고 받은 패키지만 쓴다
RUN pnpm --filter starlit-days-api deploy --prod --offline --trust-lockfile /prod/api

FROM node:26.13.1-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /prod/api ./
USER node
EXPOSE 3000
# pnpm을 거치지 않고 node가 종료 신호를 직접 받는다
CMD ["node", "--enable-source-maps", "dist/main.js"]
