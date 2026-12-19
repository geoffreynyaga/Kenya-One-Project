#!/bin/sh
# Run from the repository root with librsvg and ImageMagick installed.
set -eu
tmp=$(mktemp -d)
trap 'rm -f "$tmp/banner.svg" "$tmp/glyph.png" && rmdir "$tmp"' EXIT

# Keep the wordmark and mascot together on both light and dark pages.
{
  echo '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="352">'
  echo '<rect width="1200" height="352" rx="32" fill="#eef2f7"/>'
  sed 's/<svg /<svg x="145" y="43" width="265" height="265" /;s/currentColor/#16265e/g' brand/ostrich-mark.svg
  echo '<text x="463" y="236" font-family="Helvetica, Arial, sans-serif" font-size="172" font-weight="bold" letter-spacing="-7" fill="#16265e">Ostrich</text>'
  echo '</svg>'
} > "$tmp/banner.svg"
rsvg-convert "$tmp/banner.svg" -o docs/images/banner.png
for size in 192 512; do
  magick brand/icon-master.png -resize "${size}x${size}" -strip "app/public/logo$size.png"
done
cp app/public/logo512.png docs/images/logo512.png
sed 's/currentColor/#16265e/g' brand/ostrich-glyph.svg | rsvg-convert -w 96 -h 96 -o "$tmp/glyph.png"
magick "$tmp/glyph.png" -background '#eef2f7' -gravity center -extent 128x128 -alpha remove -define icon:auto-resize=64,32,24,16 app/public/favicon.ico
