# FSSAI compliance assistant: one Node.js process serving the web app and its API.
# Build:  docker build -t fssai-compliance .
# Run:    docker run -p 8080:8080 -e GEMINI_API_KEY=... fssai-compliance

# 1. Build stage: install everything, run the test suite, build the web app and the server bundle.
#    A failing test stops the build, so a broken version cannot become an image.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm test && npx tsc --noEmit && npm run build

# 2. Runtime stage: production dependencies and the built files only.
FROM node:22-slim
ENV NODE_ENV=production
ENV PORT=8080
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
USER node
EXPOSE 8080
CMD ["node", "dist/server.cjs"]
