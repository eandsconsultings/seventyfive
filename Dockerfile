FROM node:22-alpine
ENV NODE_ENV=production DATA_DIR=/data PORT=8080
WORKDIR /app
COPY server ./server
COPY site ./site
CMD ["node","server/server.js"]
