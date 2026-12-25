FROM node:18-bookworm-slim

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    ffmpeg \
    python3 \
    make \
    g++ \
    ca-certificates \
  && rm -rf /var/lib/apt/lists/*

COPY package.json package-lock.json* ./
RUN CXXFLAGS="-fpermissive" npm install --omit=dev --no-audit --no-fund

COPY src ./src
COPY config/triggers.example.json ./config/triggers.example.json

ENV NODE_ENV=production

CMD ["node", "src/index.js"]