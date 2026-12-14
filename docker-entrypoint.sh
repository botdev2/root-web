#!/bin/sh
set -e
mkdir -p /var/lib/root-mail
export ROOT_MAIL_DATA=/var/lib/root-mail
export ROOT_MAIL_PUBLIC_HOST=57.129.151.80
dotnet /opt/root-mail/RootMailServer.dll --http 8787 --smtp 2525 --imap 993 --submit 587 &
i=0
while [ "$i" -lt 40 ]; do
  if curl -fsS http://127.0.0.1:8787/health >/dev/null; then
    exec nginx -g 'daemon off;'
  fi
  i=$((i + 1))
  sleep 0.25
done
echo "Root mail did not open /health" >&2
exit 1
