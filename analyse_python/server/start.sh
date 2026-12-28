#!/bin/sh
# Starts the phone server and prints the address to open on the phone (same Wi-Fi).
cd "$(dirname "$0")" || exit 1
KEYFILE="${BOXE_DATA:-$HOME/boxe3d_data}/key"; mkdir -p "$(dirname "$KEYFILE")"
[ -s "$KEYFILE" ] || python3 -c "import secrets;print(secrets.token_urlsafe(12))" > "$KEYFILE"
export BOXE_KEY="${BOXE_KEY:-$(cat "$KEYFILE")}" PORT="${PORT:-8000}"
python3 - <<'PY'
import os, socket
s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
try: s.connect(('192.0.2.1', 9)); ip = s.getsockname()[0]
except OSError: ip = '127.0.0.1'
u = f"{os.environ.get('BOXE_URL', 'http://%s:%s' % (os.environ.get('HOST_IP', ip), os.environ['PORT']))}/?k={os.environ['BOXE_KEY']}"
print('\nOuvre sur le téléphone :', u, '\n')
try: import qrcode; q = qrcode.QRCode(border=1); q.add_data(u); q.print_ascii(invert=True)
except ImportError: pass
PY
exec python3 -m uvicorn app:app --host 0.0.0.0 --port "$PORT" --no-access-log
