FROM node:20-bookworm-slim AS base

# Install system dependencies
RUN apt-get update && apt-get install -y --no-install-recommends \
    git \
    curl \
    ca-certificates \
    && rm -rf /var/lib/apt/lists/*

# Install Bun
RUN curl -fsSL https://bun.sh/install | bash
ENV PATH="/root/.bun/bin:${PATH}"

# Install Claude Code CLI
RUN npm install -g @anthropic-ai/claude-code

# Install Mycelium Empire CLI
RUN npm install -g @os-eco/mycelium-empire-cli

# Set up workspace
WORKDIR /workspace

# Default entrypoint runs Claude Code
ENTRYPOINT ["claude"]
CMD ["--model", "sonnet", "--permission-mode", "bypassPermissions"]
