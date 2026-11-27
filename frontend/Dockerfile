# Multi-stage Dockerfile for HabitLoop SvelteKit BFF + Stencil components
FROM node:22-alpine AS builder
WORKDIR /workspace

COPY package.json package-lock.json ./
COPY stencil-component/package.json stencil-component/package.json
COPY svelte-app/package.json svelte-app/package.json

RUN npm ci --workspace=stencil-component --workspace=svelte-app --include-workspace-root

COPY stencil-component stencil-component
COPY svelte-app svelte-app

RUN npm run build --workspace=stencil-component && npm run build --workspace=svelte-app

FROM node:22-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=4173
ENV HOST=0.0.0.0

RUN addgroup -S habitloop && adduser -S habitloop -G habitloop

COPY --from=builder /workspace/svelte-app/build ./build
COPY --from=builder /workspace/svelte-app/package.json ./package.json
COPY --from=builder /workspace/node_modules ./node_modules

USER habitloop
EXPOSE 4173

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:4173/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "build/index.js"]
