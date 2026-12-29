# --- Build stage ---
FROM node:22.13-alpine AS build
WORKDIR /app
COPY packages/web-ui/ ./packages/web-ui/
COPY apps/admin-web/package*.json ./apps/admin-web/
WORKDIR /app/apps/admin-web
RUN npm ci
COPY apps/admin-web/ /app/apps/admin-web/
ARG VITE_API_URL=http://localhost:4000
ARG VITE_TURNSTILE_SITE_KEY=1x00000000000000000000AA
ENV VITE_API_URL=$VITE_API_URL
ENV VITE_TURNSTILE_SITE_KEY=$VITE_TURNSTILE_SITE_KEY
RUN npm run build

# --- Serve stage ---
FROM nginx:alpine
COPY --from=build /app/apps/admin-web/dist /usr/share/nginx/html
COPY apps/admin-web/nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
