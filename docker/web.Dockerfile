# Stage 1: build the React app
FROM node:22-alpine AS build

# Cypress is a dev dependency for local end-to-end tests; skip its ~500 MB browser download
ENV CYPRESS_INSTALL_BINARY=0

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

COPY index.html vite.config.js tsconfig.json ./
COPY public ./public
COPY src ./src
RUN npm run build

# Stage 2: serve the static files and proxy the API with nginx
FROM nginx:1.27-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
