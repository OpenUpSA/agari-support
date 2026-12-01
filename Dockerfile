# agari-support: the static support form plus the /api/support/requests
# submission endpoint (server.js). Nothing is compiled - this just packages the
# files and the two runtime dependencies.
FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production \
    PORT=3001

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY index.html styles.css app.js config.js server.js ./
COPY assets ./assets

USER node
EXPOSE 3001

# server.js answers /healthz with {"status":"ok"} (and which mail backend is
# active); wget is in the alpine base image.
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s \
  CMD wget -qO- http://127.0.0.1:3001/healthz >/dev/null || exit 1

CMD ["node", "server.js"]
