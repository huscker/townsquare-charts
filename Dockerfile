FROM node:24-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
COPY web/package.json web/
COPY server/package.json server/
RUN npm ci

COPY . .
RUN npm run build

FROM nginxinc/nginx-unprivileged:1.27-alpine AS frontend

COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/web/dist /app

USER 101

EXPOSE 8080

FROM node:24-slim AS backend

WORKDIR /app

COPY package.json package-lock.json ./
COPY web/package.json web/
COPY server/package.json server/
RUN npm ci --omit=dev -w server

COPY data/ data/
COPY server/ server/

ENV NODE_ENV=production

USER node

EXPOSE 8080

CMD ["node", "server/src/index.ts"]
