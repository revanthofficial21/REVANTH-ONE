# REVANTH ONE — single image, single port.
# Build:  docker build -t revanth-one .
# Run:    docker run -p 5050:5050 -e AUTH_TOKEN=change-me revanth-one

FROM node:20-alpine AS build
WORKDIR /app

COPY package.json ./
COPY client/package.json client/package-lock.json ./client/
COPY server/package.json server/package-lock.json ./server/

RUN npm --prefix server ci --omit=dev && npm --prefix client ci

COPY client ./client
COPY server ./server

RUN npm --prefix client run build


FROM node:20-alpine AS runtime
WORKDIR /app

ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=5050

COPY --from=build /app/package.json ./package.json
COPY --from=build /app/server ./server
COPY --from=build /app/client/dist ./client/dist

# Memory lives here. Mount a volume to keep it across containers:
#   docker run -v revanth-one-data:/app/data ...
RUN mkdir -p /app/data && chown node:node /app/data
ENV DATA_DIR=/app/data
VOLUME ["/app/data"]

EXPOSE 5050

# The server writes nothing, so it can also be run with --read-only.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||5050)+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

USER node

CMD ["node", "server/index.js"]
