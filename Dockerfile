# syntax=docker/dockerfile:1
FROM node:22-alpine AS build-deps
WORKDIR /app
COPY package.json package-lock.json ./
COPY database/prisma/schema.prisma ./database/prisma/schema.prisma
RUN --mount=type=cache,target=/root/.npm npm ci \
    && npx prisma generate

FROM build-deps AS build
ARG VITE_API_URL=""
ARG VITE_VOICE_TIMEOUT_MS="120000"
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_VOICE_TIMEOUT_MS=$VITE_VOICE_TIMEOUT_MS
COPY . .
RUN npm run build:frontend

FROM node:22-alpine AS production-deps
WORKDIR /app
ENV NODE_ENV=production
COPY package.json package-lock.json ./
COPY database/prisma/schema.prisma ./database/prisma/schema.prisma
RUN --mount=type=cache,target=/root/.npm npm ci --omit=dev \
    && npx prisma generate

FROM node:22-alpine AS backend
WORKDIR /app
ENV NODE_ENV=production
COPY --from=production-deps --chown=node:node /app/node_modules ./node_modules
COPY --chown=node:node package.json ./package.json
COPY --chown=node:node backend ./backend
COPY --chown=node:node database ./database
USER node
EXPOSE 4000
CMD ["node", "backend/src/server.js"]

FROM nginx:alpine AS web
COPY --from=build /app/frontend/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 3000