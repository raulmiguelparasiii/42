#!/bin/sh
set -eu
rm -rf dist
mkdir -p dist
cp index.html pwa.html pwa.webmanifest service-worker.js script.mp3 _headers dist/
cp -R atlas dist/atlas
