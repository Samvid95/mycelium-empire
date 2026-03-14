FROM oven/bun:1-alpine

WORKDIR /app

# Copy package files
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

# Copy source
COPY src/ src/
COPY agents/ agents/
COPY templates/ templates/

EXPOSE 8080

# Start the API server
CMD ["bun", "run", "src/server/index.ts"]
