FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package*.json ./
RUN npm install --no-audit --no-fund
COPY . .
RUN npm run build

FROM caddy:2-alpine
EXPOSE 8080
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/dist /srv
