# Stage 1: Install dependencies
FROM node:24-slim
WORKDIR /app

COPY package.json package-lock.json* ./

# Try legacy-peer-deps if needed
RUN npm install --legacy-peer-deps

# Stage 2: Build
# CONTROL_BUILD=1 builds the control panel, served under /control with its own routes.
ARG CONTROL_BUILD=0
ENV CONTROL_BUILD=$CONTROL_BUILD
COPY . .
RUN if [ "$CONTROL_BUILD" = "1" ]; then node scripts/prepare-control-build.mjs; fi && npm run build

# Stage 3: Run
# FROM node:24-slim AS runner
ENV NODE_ENV=production
#WORKDIR /app

COPY /app .

EXPOSE 3000
CMD ["sh", "-c", "if [ \"$CONTROL_BUILD\" = \"1\" ]; then node control-build/server.mjs; else npm start; fi"]