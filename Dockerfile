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

EXPOSE 5050
USER node

CMD ["node", "server/index.js"]
