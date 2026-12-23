#!/bin/sh
# Renders design/app-icon.svg to the app icons in public/ with headless Chrome (macOS): the iPhone home screen icon
# (180px) and the web app's (192 and 512px). Run it after changing the SVG.
set -e
here=$(cd "$(dirname "$0")" && pwd)
chrome="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
work=$(mktemp -d)
# Drawn at 1024px, then scaled down: headless Chrome opens no window under about 500px.
printf '<html><body style="margin:0;background:#14161f"><img src="file://%s/app-icon.svg" style="display:block;width:1024px"></body></html>' \
  "$here" >"$work/icon.html"
"$chrome" --headless --disable-gpu --hide-scrollbars --force-device-scale-factor=1 --user-data-dir="$work/profile" \
  --window-size=1024,1024 --screenshot="$work/icon.png" "file://$work/icon.html" 2>/dev/null
for icon in apple-touch-icon.png:180 icon-192.png:192 icon-512.png:512; do
  sips -z "${icon#*:}" "${icon#*:}" "$work/icon.png" --out "$here/../public/${icon%:*}" >/dev/null
done
rm -r "$work"
