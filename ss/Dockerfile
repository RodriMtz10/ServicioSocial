# Imagen de producción (también sirve para Render: Render fija PORT y ALMACEN_TIPO=db guarda los archivos en la base) (sin probar en el equipo de desarrollo: construye con `docker compose -f docker-compose.prod.yml build`).
FROM node:22-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates postgresql-client && rm -rf /var/lib/apt/lists/*
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json ./
# "postinstall" ejecuta «prisma generate»; no necesita conexión a la base.
COPY prisma ./prisma
COPY prisma.config.ts ./
RUN DATABASE_URL="postgresql://x:x@localhost:5432/x" npm ci

FROM deps AS build
COPY . .
RUN DATABASE_URL="postgresql://x:x@localhost:5432/x" NEXTAUTH_SECRET="solo-para-compilar" npm run build

FROM base AS run
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0 ALMACEN_DIR=/data/evidencias RESPALDOS_DIR=/data/respaldos
COPY --from=build /app /app
RUN mkdir -p /data/evidencias /data/respaldos && chown -R node:node /data /app
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||3000)+'/api/salud').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
# Aplica las migraciones pendientes y arranca.
CMD ["sh", "-c", "npx prisma migrate deploy && npm start"]
