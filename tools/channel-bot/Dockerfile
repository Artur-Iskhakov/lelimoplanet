# Leo Planet channel bot — a separate Fly app (see README.md). No dependencies: Node 24 runs the TypeScript directly.
FROM node:24-slim
ENV NODE_ENV=production STATE_FILE=/data/state.json
WORKDIR /app
COPY package.json ./
COPY src ./src
RUN mkdir -p /data
# the volume is mounted as root: hand it to the unprivileged `node` user, then run as that user
CMD ["sh", "-c", "chown -R node:node /data && exec setpriv --reuid=node --regid=node --init-groups node src/main.ts"]
