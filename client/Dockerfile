# Development image: runs the Vite dev server with hot module reload.
# See Phase 8 for a production-optimized, multi-stage build.
FROM node:24-alpine

WORKDIR /app

COPY package.json package-lock.json* ./
RUN npm install

COPY . .

EXPOSE 5173

CMD ["npm", "run", "dev", "--", "--host"]
