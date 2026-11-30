# 读书会网站 web 服务（编码计划 §7.2）：只含运行时依赖与 src/、public/、migrations/，以非 root 用户运行。
FROM node:22-alpine
ENV NODE_ENV=production PORT=8080
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --no-audit --no-fund && npm cache clean --force
COPY src ./src
COPY public ./public
COPY migrations ./migrations
USER 10001
EXPOSE 8080
CMD ["node", "src/server.js"]
