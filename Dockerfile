# Leo Planet — production image for Fly.io (see docs/DEPLOY.md)
# 1) build the client (Vite) and bundle the server (esbuild) — nothing from node_modules is needed at runtime
FROM node:24-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# 2) small runtime: Node + dist/ only. Saves live on the Fly volume at /data.
FROM node:24-slim
ARG LEO_BUILD=dev
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 LEO_DATA=/data LEO_BUILD=$LEO_BUILD
WORKDIR /app
COPY --from=build /app/dist ./dist
COPY tools/leo-admin.mjs ./admin.mjs
RUN mkdir -p /data
EXPOSE 3000
# the volume is mounted as root: give it to the unprivileged `node` user, then run the game as that user (PID 1, gets SIGINT/SIGTERM)
CMD ["sh", "-c", "chown -R node:node /data && exec setpriv --reuid=node --regid=node --init-groups node dist/server.mjs"]
