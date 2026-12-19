FROM node:24-bookworm-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 OPS_STANDALONE=1
COPY . .
RUN npm ci --no-fund --no-audit && npm run build && \
    cp -R public .next/standalone/ && cp -R .next/static .next/standalone/.next/

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 OPS_DATA_DIR=/data HOSTNAME=0.0.0.0 PORT=3000
RUN mkdir /data && chown node:node /data
COPY --chown=node:node --from=build /app/.next/standalone ./
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD node -e "fetch('http://127.0.0.1:3000/api/health').then(r=>process.exit(r.ok?0:1))"
CMD ["node","server.js"]
