FROM node:20-alpine
WORKDIR /app
COPY package*.json ./
RUN npm install --omit=dev
COPY . .
# Run as the unprivileged "node" user instead of root
USER node
EXPOSE 4000
CMD ["sh", "-c", "node src/migrate.js && node src/seed.js && node src/server.js"]
