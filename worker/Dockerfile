FROM node:24-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates git ripgrep python3 && rm -rf /var/lib/apt/lists/*
RUN npm install --global --no-audit --no-fund @openai/codex@0.172.0 @anthropic-ai/claude-code@2.1.348 && npm cache clean --force
RUN git config --system --add safe.directory /work
COPY *.mjs /opt/foundry/
USER node
WORKDIR /home/node
RUN codex --version && claude --version
