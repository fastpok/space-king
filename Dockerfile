# syntax=docker/dockerfile:1

FROM node:22-alpine AS builder
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@latest --activate

COPY pnpm-lock.yaml pnpm-workspace.yaml package.json tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/tsconfig.json packages/shared/
COPY packages/server/package.json packages/server/tsconfig.json packages/server/
COPY packages/client/package.json packages/client/tsconfig.json packages/client/

RUN pnpm install --frozen-lockfile

COPY packages/shared/src/ packages/shared/src/
COPY packages/server/src/ packages/server/src/
COPY packages/client/src/ packages/client/src/
COPY packages/client/index.html packages/client/vite.config.ts packages/client/
COPY packages/client/public/ packages/client/public/

RUN pnpm run build

FROM node:22-alpine AS server
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@latest --activate

COPY --from=builder /app/pnpm-lock.yaml /app/pnpm-workspace.yaml /app/package.json ./
COPY --from=builder /app/packages/shared/package.json ./packages/shared/
COPY --from=builder /app/packages/shared/dist/ ./packages/shared/dist/
COPY --from=builder /app/packages/server/package.json ./packages/server/
COPY --from=builder /app/packages/server/dist/ ./packages/server/dist/

RUN pnpm install --frozen-lockfile --prod
CMD ["node", "packages/server/dist/index.js"]

FROM nginx:alpine AS nginx
COPY --from=builder /app/packages/client/dist/ /usr/share/nginx/html/
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
