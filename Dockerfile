# --- build stage ---
FROM node:20-alpine AS builder

WORKDIR /app

# 安裝 pnpm
RUN npm install -g pnpm

# 先複製 package.json + pnpm-lock.yaml（pnpm 專用）
COPY package.json pnpm-lock.yaml ./

# 安裝依賴
RUN pnpm install --frozen-lockfile

# 再複製整個專案
COPY . .

# 建置 Next.js
RUN pnpm build


# --- run stage ---
FROM node:20-alpine AS runner

WORKDIR /app
ENV NODE_ENV=production

# 安裝 pnpm（runtime 需要執行 pnpm start）
RUN npm install -g pnpm

# 帶入 build 結果
COPY --from=builder /app/package.json ./
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/next.config.* ./

EXPOSE 3000

CMD ["pnpm", "start"]
