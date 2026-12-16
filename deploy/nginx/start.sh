#!/bin/sh
set -eu
case "${ASTER_DEPLOYMENT:?}" in cloud|private) ;; *) exit 64 ;; esac
case "${ASTER_LOCALE:?}" in zh-CN|en) ;; *) exit 64 ;; esac
# Match the complete environment value, including any embedded newlines.
LC_ALL=C awk 'BEGIN {
  origin = ENVIRON["ASTER_API_UPSTREAM"]
  if (origin !~ /^https?:\/\/[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)*(:[1-9][0-9]*)?$/) exit 64
  if (split(origin, parts, ":") == 3 && parts[3]+0 > 65535) exit 64
}'
envsubst '$ASTER_DEPLOYMENT $ASTER_LOCALE $ASTER_API_UPSTREAM' < /etc/nginx/default.conf.template > /tmp/default.conf
nginx -t
exec nginx -g 'daemon off;'
