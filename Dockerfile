FROM mcr.microsoft.com/dotnet/sdk:8.0 AS mailbuild
WORKDIR /src
COPY mail-server/ .
RUN dotnet publish -c Release -o /out

FROM node:22-alpine AS webbuild
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM mcr.microsoft.com/dotnet/aspnet:8.0
RUN apt-get update \
  && apt-get install -y --no-install-recommends nginx curl ca-certificates \
  && rm -rf /var/lib/apt/lists/* \
  && rm -f /etc/nginx/sites-enabled/default
COPY nginx.conf /etc/nginx/sites-enabled/default
COPY docker-entrypoint.sh /docker-entrypoint.sh
RUN chmod +x /docker-entrypoint.sh
COPY --from=webbuild /app/dist /usr/share/nginx/html
COPY --from=mailbuild /out /opt/root-mail
EXPOSE 80 993 587
ENTRYPOINT ["/docker-entrypoint.sh"]
