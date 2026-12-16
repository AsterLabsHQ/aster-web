FROM node:22.17.1-alpine@sha256:5539840ce9d013fa13e3b9814c9353024be7ac75aca5db6d039504a56c04ea59 AS build
WORKDIR /web
ENV NODE_OPTIONS=--max-old-space-size=3072
COPY . .
RUN corepack enable && pnpm install --frozen-lockfile && pnpm --filter @aster/web run build

FROM nginxinc/nginx-unprivileged:stable-alpine@sha256:f5116ed4606f3eb015dd4a8e28cb9b351476dc0ad4bc6e9f93b19cec130cdf03
COPY --from=build /web/apps/web/dist/index.html /srv/web/index.html
COPY --from=build /web/apps/web/dist/assets/ /srv/web/assets/
COPY deploy/nginx/nginx.conf /etc/nginx/nginx.conf
COPY deploy/nginx/default.conf.template deploy/nginx/errors.js deploy/nginx/headers.conf /etc/nginx/
COPY --chmod=755 deploy/nginx/start.sh /start.sh
RUN sh -n /start.sh
USER 101:101
EXPOSE 8080
ENTRYPOINT ["/start.sh"]
