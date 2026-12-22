FROM node:22-slim
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build
ENV NODE_ENV=production
CMD ["sh", "-c", "node scripts/init-db.mjs && npx next start -p ${PORT:-3000}"]
