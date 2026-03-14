FROM oven/bun:1-alpine

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

COPY src/ src/
COPY agents/ agents/
COPY templates/ templates/

RUN mkdir -p /data

EXPOSE 8080

CMD ["bun", "run", "src/server/main.ts"]
