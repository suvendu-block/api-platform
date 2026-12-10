FROM oven/bun:1.4.5

WORKDIR /app

# Install dependencies first (for better caching)
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

# Copy source code
COPY . .

# Expose port
EXPOSE 5000

# Start the server
CMD ["bun", "run", "server.ts"]
