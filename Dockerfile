# Wazn API — one image for the server, migrations and the seed.
FROM node:24-bookworm-slim

RUN apt-get update \
  && apt-get install -y --no-install-recommends openssl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV HUSKY=0 \
  NEXT_TELEMETRY_DISABLED=1 \
  CHECKPOINT_DISABLE=1

# Dependencies first so code changes don't reinstall them. postinstall runs `prisma generate`.
COPY package.json package-lock.json prisma.config.ts ./
COPY prisma ./prisma
RUN npm ci

COPY . .
RUN npm run build

ENV NODE_ENV=production \
  PORT=3000
EXPOSE 3000

# Media uploads live in /app/public/media/uploads (a volume in docker-compose).
CMD ["node", "dist/main.js"]
