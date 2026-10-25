FROM oven/bun:1
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production
COPY agent ./agent
COPY src/lib/agent/split-answer.ts ./src/lib/agent/split-answer.ts
ENV AGENT_HOST=0.0.0.0
ENV PORT=8080
EXPOSE 8080
CMD ["bun", "agent/server.mjs"]
