FROM node:22-alpine AS build

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY tsconfig.json drizzle.config.ts vitest.config.ts ./
COPY src ./src
COPY tests ./tests

RUN npm run build

FROM node:22-alpine AS production

WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm install --omit=dev

COPY --from=build /app/dist ./dist
COPY drizzle ./drizzle

EXPOSE 3002

CMD ["node", "dist/src/server.js"]
