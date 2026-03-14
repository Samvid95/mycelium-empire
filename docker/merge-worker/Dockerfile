FROM oven/bun:1-alpine

RUN apk add --no-cache git

WORKDIR /app

# Copy package files
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

# Copy source
COPY src/ src/
COPY agents/ agents/
COPY templates/ templates/

# Merge worker runs continuously, polling the merge queue
CMD ["bun", "run", "src/server/index.ts"]
