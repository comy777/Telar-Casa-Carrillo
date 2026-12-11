# syntax=docker/dockerfile:1
# Imagen de la tienda (@telar/storefront).
# Contexto de build: la RAÍZ del repositorio (el monorepo necesita los workspaces):
#   docker build -f apps/storefront/Dockerfile -t telar-tienda .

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
COPY apps/storefront ./apps/storefront

# Las NEXT_PUBLIC_* se incrustan en el bundle al compilar (Railway pasa las variables
# del servicio como build args cuando el Dockerfile las declara).
ARG NEXT_PUBLIC_API_URL
ARG NEXT_PUBLIC_SITE_URL
ARG NEXT_PUBLIC_CHECKOUT_DISABLED=false
# El build prerenderiza el catálogo y necesita alcanzar la API. La red privada de Railway
# (*.railway.internal) no existe durante el build, así que por defecto se usa la URL pública.
ARG BUILD_API_URL
ENV NEXT_PUBLIC_API_URL=$NEXT_PUBLIC_API_URL \
    NEXT_PUBLIC_SITE_URL=$NEXT_PUBLIC_SITE_URL \
    NEXT_PUBLIC_CHECKOUT_DISABLED=$NEXT_PUBLIC_CHECKOUT_DISABLED \
    NEXT_OUTPUT=standalone

RUN test -n "$NEXT_PUBLIC_API_URL" || (echo "Falta NEXT_PUBLIC_API_URL" && exit 1) \
  && API_URL_INTERNAL="${BUILD_API_URL:-$NEXT_PUBLIC_API_URL}" npm run build -w @telar/storefront

# ---------- Ejecución ----------
FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3000

COPY --from=build --chown=node:node /app/apps/storefront/.next/standalone ./
COPY --from=build --chown=node:node /app/apps/storefront/.next/static ./apps/storefront/.next/static

USER node
EXPOSE 3000
# Railway define PORT; en otro entorno se usa 3000.
CMD ["node", "apps/storefront/server.js"]
