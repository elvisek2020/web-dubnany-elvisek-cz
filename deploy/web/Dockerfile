# Izometrické Dubňany: nginx, který servíruje vyrenderovanou mapu (statická složka site/ z izomapy).
# Obsah mapy NENÍ součástí image. Na serveru je připojený read-only jako releases/<verze>/ a symlink
# releases/current na aktivní verzi. Image obsahuje jen konfiguraci nginx a /health.
# Build kontext je složka deploy/ (viz .github/workflows/docker.yml a docker-compose.local.yml).
#
# Oficiální image nginx (dostává bezpečnostní opravy nejdřív; nginx-unprivileged zaostával: 1.30.6 bez oprav
# CVE-2026-121810/123007/123634/123633/132779), upravený na běh bez roota stejně jako nginx-unprivileged.
FROM nginx:1.30.8-alpine

# Commit, ze kterého je image postavený (GitHub Actions předá build-arg). Vrací ho /health.
ARG GIT_SHA=""

COPY version.json /tmp/version.json
# Běh pod uživatelem nginx (UID 101): bez direktivy user, pid a dočasné soubory v /tmp,
# conf.d a cache zapisovatelné (entrypoint do conf.d při startu vyrobí konfiguraci ze šablony).
# /health = verze a commit IMAGE. Verze mapy je zvlášť v /verze.json (zapisuje ji deploy/publikuj.sh).
RUN sed -i -e '/^user /d' -e 's,^pid .*;,pid /tmp/nginx.pid;,' /etc/nginx/nginx.conf \
 && sed -i '/^http {/a\    client_body_temp_path /tmp/client_temp;\n    proxy_temp_path /tmp/proxy_temp;\n    fastcgi_temp_path /tmp/fastcgi_temp;\n    uwsgi_temp_path /tmp/uwsgi_temp;\n    scgi_temp_path /tmp/scgi_temp;' /etc/nginx/nginx.conf \
 && rm -f /etc/nginx/conf.d/default.conf \
 && chown -R 101:101 /etc/nginx/conf.d /var/cache/nginx \
 && v="$(sed -n 's/.*"version"[^"]*"\([^"]*\)".*/\1/p' /tmp/version.json)" \
 && c="$(printf '%.7s' "$GIT_SHA")" \
 && printf '{"status":"ok","version":"%s","commit":"%s"}\n' "$v" "${c:-dev}" > /etc/nginx/health.json \
 && chmod 644 /etc/nginx/health.json \
 && rm -f /tmp/version.json \
 && mkdir -p /srv/releases /srv/zive
COPY web/default.conf.template /etc/nginx/templates/default.conf.template
USER 101

# Do zveřejnění mapy se nic neindexuje. V produkci se hodnota mění v .env na serveru (ROBOTS_TAG=all).
ENV ROBOTS_TAG="noindex, nofollow" \
    NGINX_ENVSUBST_FILTER="^ROBOTS_TAG$"

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q --spider http://127.0.0.1:8000/health || exit 1
