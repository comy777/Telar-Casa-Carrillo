# syntax=docker/dockerfile:1
# Imagen del panel administrativo (@telar/admin).
# Contexto de build: la RAÍZ del repositorio (el monorepo necesita los workspaces):
#   docker build -f apps/admin/Dockerfile -t telar-admin .

# ---------- Compilación ----------
FROM node:22-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
# Misma versión de npm que generó package-lock.json (la npm 10 de node:22 resuelve distinto).
RUN npm install -g npm@11.20.0

# Primero solo los manifiestos, para que la capa de dependencias se reutilice.
COPY package.json package-lock.json ./
COPY apps/storefront/package.json apps/storefront/
COPY apps/admin/package.json apps/admin/
COPY packages/api-client/package.json packages/api-client/
COPY packages/ui/package.json packages/ui/
COPY packages/config/package.json packages/config/
RUN npm ci

COPY packages ./packages
COPY apps/admin ./apps/admin

# Las NEXT_PUBLIC_* se incrustan en el bundle (y en la CSP) al compilar. Railway pasa las
# variables del servicio como build args cuando el Dockerfile las declara.
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_STOREFRONT_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_STOREFRONT_URL=$NEXT_PUBLIC_STOREFRONT_URL \
    NEXT_OUTPUT=standalone

RUN test -n "$NEXT_PUBLIC_API_URL" || (echo "Falta NEXT_PUBLIC_API_URL" && exit 1) \
  && npm run build -w @telar/admin

# ---------- Ejecución ----------
FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3002

COPY --from=build --chown=node:node /app/apps/admin/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/admin/.next/static ./apps/admin/.next/static

USER node
EXPOSE 3002
# Railway define PORT; en otro entorno se usa 3002.
CMD ["node", "apps/admin/server.js"]
