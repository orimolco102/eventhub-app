FROM node:22-alpine
WORKDIR /app

# Install dependencies first: this layer is cached until package*.json changes.
COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

# Mission requirement: run as a regular user, not root. node:alpine ships a "node" user.
USER node

ENV PORT=3000
EXPOSE 3000
CMD ["node", "app.js"]
