# Izometrické Dubňany: nginx, který servíruje vyrenderovanou mapu (statická složka site/ z izomapy).
# Obsah mapy NENÍ součástí image. Na serveru je připojený read-only jako releases/<verze>/ a symlink
# releases/current na aktivní verzi. Image obsahuje jen konfiguraci nginx a /health.
# Build kontext je složka deploy/ (viz .github/workflows/docker.yml a docker-compose.local.yml).
FROM nginxinc/nginx-unprivileged:1.30.6-alpine

# Commit, ze kterého je image postavený (GitHub Actions předá build-arg). Vrací ho /health.
ARG GIT_SHA=""

USER root
COPY version.json /tmp/version.json
# /health = verze a commit IMAGE. Verze mapy je zvlášť v /verze.json (zapisuje ji deploy/publikuj.sh).
# Výchozí default.conf (port 8080) se maže. Náš vznikne při startu ze šablony (envsubst, ROBOTS_TAG).
RUN v="$(sed -n 's/.*"version"[^"]*"\([^"]*\)".*/\1/p' /tmp/version.json)" \
 && c="$(printf '%.7s' "$GIT_SHA")" \
 && printf '{"status":"ok","version":"%s","commit":"%s"}\n' "$v" "${c:-dev}" > /etc/nginx/health.json \
 && chmod 644 /etc/nginx/health.json \
 && rm -f /tmp/version.json /etc/nginx/conf.d/default.conf \
 && mkdir -p /srv/releases /srv/zive
COPY web/default.conf.template /etc/nginx/templates/default.conf.template
USER 101

# Do zveřejnění mapy se nic neindexuje. V produkci se hodnota mění v .env na serveru (ROBOTS_TAG=all).
ENV ROBOTS_TAG="noindex, nofollow" \
    NGINX_ENVSUBST_FILTER="^ROBOTS_TAG$"

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
    CMD wget -q --spider http://127.0.0.1:8000/health || exit 1
