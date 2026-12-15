# ===== build stage: exporta la web estatica de Expo =====
FROM node:22-bookworm-slim AS build
WORKDIR /app
# Dependencias primero (cachea si package*.json no cambia)
COPY package.json package-lock.json ./
RUN npm ci
# S2-12: la URL publica de la API entra como build-arg (no se copia .env; ver .dockerignore).
ARG EXPO_PUBLIC_API_BASE
ENV EXPO_PUBLIC_API_BASE=$EXPO_PUBLIC_API_BASE
COPY . .
RUN test -n "$EXPO_PUBLIC_API_BASE" || (echo "Falta --build-arg EXPO_PUBLIC_API_BASE" >&2; exit 1)
RUN npx expo export -p web

# ===== runtime stage: nginx sirve dist/ =====
FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
