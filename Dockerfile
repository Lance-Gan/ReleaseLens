FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production \
    RELEASELENS_BIND=0.0.0.0 \
    RELEASELENS_ORIGIN=http://127.0.0.1:4173 \
    PORT=4173
COPY package.json LICENSE ./
COPY scripts/serve.js ./scripts/
COPY lib/service.js ./lib/
COPY api/openapi.json ./api/
COPY docs/ ./docs/
USER node
EXPOSE 4173
HEALTHCHECK --interval=30s --timeout=4s --start-period=3s --retries=3 \
    CMD ["node", "-e", "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"]
CMD ["node", "scripts/serve.js"]
