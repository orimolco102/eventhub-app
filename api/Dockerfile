FROM node:22-alpine
WORKDIR /app

# Install only production dependencies (no jest / test DB in the image).
COPY package*.json ./
RUN npm ci --omit=dev

COPY . .

# Mission requirement: run as a regular user, not root.
USER node

ENV PORT=5000
EXPOSE 5000
CMD ["node", "server.js"]
