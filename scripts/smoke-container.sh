#!/bin/sh
# Run the normal container command, without network access or host port mappings.
set -eu
image=$(docker build --network=none -q .)
container=$(docker run --rm --detach --network none --read-only --cap-drop ALL \
  --security-opt no-new-privileges --memory 192m --pids-limit 64 "$image")
trap 'docker stop --time 5 "$container" >/dev/null' EXIT
docker exec "$container" node -e '
const assert = require("node:assert/strict");
const url = "http://127.0.0.1:4173";
assert.notEqual(process.getuid(), 0);
(async () => {
  const health = await (await fetch(url + "/healthz")).json();
  assert.deepEqual(health, { status: "ok", version: require("./package.json").version });
  const api = await (await fetch(url + "/api/v1/openapi.json")).json();
  assert.equal(api.info.version, health.version);
  const html = await (await fetch(url)).text();
  assert.ok(html.includes("data-service=\"local\""));
  const assets = [...html.matchAll(/(?:src|href)="((?:js\/[a-z0-9]+\.js|style\.css|img\/mark\.svg)\?v=[^"]+)"/g)].map(m => m[1]);
  for (const name of ["app", "map", "inspector", "evidence", "commands", "layout", "plane"]) {
    assert.ok(assets.includes("js/" + name + ".js?v=" + health.version));
  }
  for (const file of new Set(assets)) {
    const asset = await fetch(url + "/" + file);
    assert.equal(asset.status, 200, file);
    assert.ok((await asset.arrayBuffer()).byteLength > 0, file);
  }
  const font = await fetch(url + "/fonts/plex-sans.woff2");
  assert.equal(font.headers.get("content-type"), "font/woff2");
  assert.equal(Buffer.from(await font.arrayBuffer()).toString("ascii", 0, 4), "wOF2");
  assert.equal((await fetch(url + "/lib/service.js")).status, 404);
  const invalid = await fetch(url + "/api/v1/compare", {
    method: "POST", headers: { "content-type": "application/json" }, body: "{}",
  });
  assert.equal(invalid.status, 400);
  console.log("Container", health.version, "passed health, static assets, validation and non-root checks");
})().catch(err => { console.error(err); process.exitCode = 1; });
'
