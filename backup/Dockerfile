FROM node:22-alpine
RUN apk add --no-cache mongodb-tools
WORKDIR /app
COPY package*.json ./
RUN npm ci --omit=dev
COPY . .
USER node
CMD ["node", "backup.js"]