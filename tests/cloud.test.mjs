// Run after db:generate: node --experimental-transform-types tests/cloud.test.mjs
// Uses real SQLite migration SQL and tiny in-memory R2 fixtures; never touches hosted data.
import { test } from "node:test";
import assert from "node:assert/strict";
import { DatabaseSync } from "node:sqlite";
import { createHash, randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { handleCloudRequest, ACCOUNT_QUOTA, TRIAL_MAX_UPLOAD } from "../lib/cloud.ts";

const root = resolve(import.meta.dirname, "..");
const migrations = readdirSync(resolve(root, "drizzle")).filter(name => name.endsWith(".sql")).sort();
assert.ok(migrations.length, "Generate the declaration-owned D1 migrations before running this test.");

class Statement {
  constructor(db, sql, values = []) { this.db = db; this.sql = sql; this.values = values; }
  bind(...values) { assert.ok(values.length <= 100, "D1 permits at most 100 bound parameters"); return new Statement(this.db, this.sql, values); }
  async first() { return this.db.prepare(this.sql).get(...this.values) ?? null; }
  async all() { return { results: this.db.prepare(this.sql).all(...this.values), success: true, meta: {} }; }
  execute() { const result = this.db.prepare(this.sql).run(...this.values); return { results: [], success: true, meta: { changes: Number(result.changes) } }; }
  async run() { return this.execute(); }
}
class SQLiteD1 {
  constructor() {
    this.sqlite = new DatabaseSync(":memory:");
    for (const name of migrations) this.sqlite.exec(readFileSync(resolve(root, "drizzle", name), "utf8"));
  }
  prepare(sql) { return new Statement(this.sqlite, sql); }
  async batch(statements) {
    this.sqlite.exec("BEGIN IMMEDIATE");
    try { const values = statements.map(statement => statement.execute()); this.sqlite.exec("COMMIT"); return values; }
    catch (error) { this.sqlite.exec("ROLLBACK"); throw error; }
  }
}
class TinyR2 {
  objects = new Map();
  onPut = null;
  async put(key, stream, options = {}) {
    assert.ok(stream instanceof ReadableStream, "large bodies must be streamed into R2");
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer());
    const hash = createHash("sha256").update(bytes).digest();
    if (options.sha256 && options.sha256 !== hash.toString("hex")) throw new Error("checksum mismatch");
    const object = { key, size: bytes.length, bytes, checksums: options.sha256 ? { sha256: Uint8Array.from(hash).buffer } : {}, customMetadata: options.customMetadata ?? {} };
    if (this.onPut) { const callback = this.onPut; this.onPut = null; callback(key); }
    this.objects.set(key, object);
    return object;
  }
  async head(key) { return this.objects.get(key) ?? null; }
  async get(key, options) {
    const object = this.objects.get(key);
    if (!object) return null;
    const bytes = options?.range ? object.bytes.slice(options.range.offset, options.range.offset + options.range.length) : object.bytes;
    return { ...object, body: new ReadableStream({ start(controller) { controller.enqueue(bytes); controller.close(); } }) };
  }
  async delete(keys) { for (const key of Array.isArray(keys) ? keys : [keys]) this.objects.delete(key); }
}

test("cloud API: owned records, leases, quotas, replay protection, jobs, and release integrity", async (t) => {
  const DB = new SQLiteD1(), BUCKET = new TinyR2(), env = { DB, BUCKET };
  const origin = "https://guangfan-test.chatgpt.site";
  const alice = { "oai-authenticated-user-id": "alice", "oai-authenticated-user-email": "alice@example.test" };
  const bob = { "oai-authenticated-user-id": "bob", "oai-authenticated-user-email": "bob@example.test" };
  const sha = bytes => createHash("sha256").update(bytes).digest("hex");
  const raw = (path, bytes, headers, method = "POST") => handleCloudRequest(new Request(origin + path, {
    method, headers: { "Content-Type": "application/octet-stream", "Content-Length": String(bytes.length), ...headers }, body: bytes,
  }), env);
  const request = (path, body, headers = {}) => handleCloudRequest(new Request(origin + path, body === undefined ? { headers } : {
    method: "POST", headers: { "Content-Type": "application/json", Origin: origin, ...headers }, body: JSON.stringify(body),
  }), env);
  const value = async response => { const parsed = await response.json(); assert.notEqual(response.status, 500, parsed.error); return parsed; };
  const a = await value(await request("/api/me", undefined, alice));
  const b = await value(await request("/api/me", undefined, bob));
  const browser = { ...alice, "X-CSRF-Token": a.csrf, Origin: origin };
  const bobBrowser = { ...bob, "X-CSRF-Token": b.csrf, Origin: origin };
  let device, bearer, secondBearer, mediaId, work, videoHash, pendingDelete;

  await t.test("missing identity and cross-origin mutations are rejected", async () => {
    assert.equal((await request("/api/me")).status, 401);
    assert.equal((await request("/api/pair", {}, { ...browser, Origin: "https://elsewhere.test" })).status, 403);
    assert.equal((await request("/api/pair", {}, { ...alice, "X-CSRF-Token": "wrong" })).status, 403);
  });
  await t.test("pair codes are single-use and provide scoped bearer devices", async () => {
    const pair = await value(await request("/api/pair", {}, browser));
    const results = await Promise.all([request("/api/agent/pair", { code: pair.code }), request("/api/agent/pair", { code: pair.code })]);
    assert.deepEqual(results.map(row => row.status).sort(), [200,400]);
    device = await value(results.find(row => row.status === 200));
    bearer = { Authorization: `Bearer ${device.token}` };
    assert.equal((await request("/api/agent/poll", { status: {} }, { Authorization: `Bearer ${"a".repeat(80)}` })).status, 401);
    const another = await value(await request("/api/pair", {}, browser));
    const paired = await value(await request("/api/agent/pair", { code: another.code }));
    secondBearer = { Authorization: `Bearer ${paired.token}` };
  });
  await t.test("board status accepts a complete 100-item playlist and bounds excessive input", async () => {
    const paths = Array.from({ length: 100 }, (_, i) => `/userdata/display-images/portrait-library-${String(i).padStart(32, "0")}.mp4`);
    const status = { connected: true, transport: "wifi", path: paths[0], nextPath: paths[1],
      playlistPaths: paths, volume: 25, loop: true, loopGapSeconds: 0, playlistActive: true,
      playlistIndex: 0, display: { available: true, width: 800, height: 1280, size: "800x1280" } };
    assert.ok(JSON.stringify(status).length > 8000);
    assert.equal((await request("/api/agent/poll", { status }, bearer)).status, 200);
    const stored = await value(await request("/api/library", undefined, alice));
    assert.deepEqual(stored.devices.find(row => row.status.transport === "wifi").status.playlistPaths, status.playlistPaths);
    assert.equal((await request("/api/agent/poll", { status: { note: "x".repeat(16000) } }, bearer)).status, 400);
  });
  await t.test("upload validates names, sizes, quota, and ownership", async () => {
    const bytes = Buffer.from("tiny-video-input");
    assert.equal((await raw("/api/upload", bytes, { ...browser, "X-File-Name": "bad.exe" })).status, 400);
    assert.equal((await raw("/api/upload", bytes, { ...browser, "X-File-Name": "video.mp4", "X-Output-Size": "99x99" })).status, 400);
    assert.equal((await raw("/api/upload", bytes, { ...browser, "X-File-Name": "video.mp4", "Content-Length": String(TRIAL_MAX_UPLOAD + 1) })).status, 413);
    const upload = await raw("/api/upload", bytes, { ...browser, "X-File-Name": encodeURIComponent("客户试片.mp4"), "X-Output-Size": "1280x800" });
    assert.equal(upload.status, 202); mediaId = (await value(upload)).id;
    const library = await value(await request("/api/library", undefined, alice));
    assert.equal(library.media.length, 1); assert.equal(library.usage.bytes, bytes.length);
    assert.equal((await value(await request("/api/library", undefined, bob))).media.length, 0);
    assert.equal((await request(`/api/media/${mediaId}/original`, undefined, bob)).status, 404);
    assert.equal((await request("/api/delete", { mediaIds: [mediaId] }, bobBrowser)).status, 409);
    DB.sqlite.prepare("UPDATE media SET bytes=? WHERE id=?").run(ACCOUNT_QUOTA, mediaId);
    assert.equal((await raw("/api/upload", bytes, { ...browser, "X-File-Name": "more.mp4" })).status, 409);
    DB.sqlite.prepare("UPDATE media SET bytes=? WHERE id=?").run(bytes.length, mediaId);
  });
  await t.test("processing cap cannot be bypassed by concurrent uploads", async () => {
    for (let i = 0; i < 19; i++) DB.sqlite.prepare("INSERT INTO media(id,owner,title,original,kind,state,created) VALUES(?,?,?,?,?,?,?)").run(randomBytes(16).toString("hex"), "alice", "queued", "queued.mp4", "video", "processing", Date.now()/1000);
    assert.equal((await raw("/api/upload", Buffer.from("test"), { ...browser, "X-File-Name": "full.mp4" })).status, 409);
    DB.sqlite.prepare("DELETE FROM media WHERE id=(SELECT id FROM media WHERE title='queued' LIMIT 1)").run();
    const competing = await Promise.all([raw("/api/upload", Buffer.from("one"), { ...browser, "X-File-Name": "concurrent.mp4" }), raw("/api/upload", Buffer.from("two"), { ...browser, "X-File-Name": "concurrent.mp4" })]);
    assert.deepEqual(competing.map(response => response.status).sort(), [202,409]);
    DB.sqlite.prepare("DELETE FROM media WHERE title='concurrent'").run();
    DB.sqlite.prepare("DELETE FROM media WHERE title='queued'").run();
  });
  await t.test("only one assistant can claim an input and read its original", async () => {
    assert.equal((await request(`/api/media/${mediaId}/original`, undefined, bearer)).status, 403);
    const claims = await Promise.all([request("/api/agent/prepare", {}, bearer), request("/api/agent/prepare", {}, secondBearer)]);
    const claimValues = await Promise.all(claims.map(value));
    assert.equal(claimValues.filter(row => row.work).length, 1);
    work = claimValues.find(row => row.work).work;
    if (!claimValues[0].work) [bearer,secondBearer] = [secondBearer,bearer];
    assert.equal(work.width, 1280); assert.equal(work.height, 800);
    assert.equal((await request(work.inputUrl, undefined, bearer)).status, 200);
    assert.equal((await request(work.inputUrl, undefined, secondBearer)).status, 403);
  });
  await t.test("stale preparation writes and checksum corruption never commit", async () => {
    const bytes = Buffer.from("prepared-video"); videoHash = sha(bytes);
    const headers = { ...bearer, "X-Prepare-Lease": work.lease, "X-File-Sha256": videoHash };
    assert.equal((await raw(`/api/agent/prepared/${mediaId}/video`, bytes, { ...headers, "X-Prepare-Lease": "b".repeat(48) })).status, 409);
    assert.equal((await raw(`/api/agent/prepared/${mediaId}/video`, bytes, { ...headers, "X-File-Sha256": "0".repeat(64) })).status, 400);
    assert.equal((await raw(`/api/agent/prepared/${mediaId}/video`, bytes, headers)).status, 200);
    assert.equal((await request("/api/agent/prepare-complete", { id: mediaId, lease: work.lease, sha256: videoHash, duration: 5, width: 1280, height: 800 }, bearer)).status, 409);
    const thumb = Buffer.from("tiny-jpeg");
    assert.equal((await raw(`/api/agent/prepared/${mediaId}/thumb`, thumb, { ...headers, "X-File-Sha256": sha(thumb) })).status, 200);
  });
  await t.test("completion verifies dimensions, duration, artifacts and is idempotent", async () => {
    const completion = { id: mediaId, lease: work.lease, sha256: videoHash, duration: 5, width: 1280, height: 800 };
    assert.equal((await request("/api/agent/prepare-complete", { ...completion, duration: 601 }, bearer)).status, 400);
    assert.equal((await request("/api/agent/prepare-complete", { ...completion, width: 800, height: 1280 }, bearer)).status, 400);
    assert.equal((await request("/api/agent/prepare-complete", completion, bearer)).status, 200);
    assert.equal((await request("/api/agent/prepare-complete", completion, bearer)).status, 200);
    const library = await value(await request("/api/library", undefined, alice));
    assert.equal(library.media[0].state, "ready");
  });
  await t.test("media range reads remain private and correctly bounded", async () => {
    const full = await request(`/api/media/${mediaId}/video`, undefined, alice);
    assert.equal(full.status, 200); assert.equal(await full.text(), "prepared-video");
    const partial = await request(`/api/media/${mediaId}/video`, undefined, { ...alice, Range: "bytes=2-5" });
    assert.equal(partial.status, 206); assert.equal(await partial.text(), "epar");
    assert.equal((await request(`/api/media/${mediaId}/video`, undefined, { ...alice, Range: "bytes=999-" })).status, 416);
    assert.equal((await request(`/api/media/${mediaId}/video`, undefined, bob)).status, 404);
  });
  await t.test("two controls cannot reserve one device; poll and ack are scoped", async () => {
    await value(await request("/api/agent/poll", { status: { connected: true } }, bearer));
    const ownedDevice = DB.sqlite.prepare("SELECT id FROM devices WHERE token=?").get(sha(Buffer.from(bearer.Authorization.slice(7))));
    const body = { deviceId: ownedDevice.id, action: "play", mediaId, volume: 25, loop: true };
    const controls = await Promise.all([request("/api/control", body, browser), request("/api/control", body, browser)]);
    assert.deepEqual(controls.map(row => row.status).sort(), [202,409]);
    assert.equal((await request("/api/control", { ...body, volume: 101 }, browser)).status, 409);
    assert.equal((await request("/api/control", body, bobBrowser)).status, 409);
    const job = (await value(await request("/api/agent/poll", { status: { connected: true } }, bearer))).job;
    assert.equal(job.action, "play"); assert.equal(job.payload.entries[0].sha256, videoHash);
    assert.equal((await request("/api/agent/ack", { id: job.id, ok: true, result: {} }, secondBearer)).status, 404);
    assert.equal((await request("/api/agent/ack", { id: job.id, ok: true, result: {} }, bearer)).status, 200);
    assert.equal((await request("/api/agent/ack", { id: job.id, ok: true, result: {} }, bearer)).status, 200);
    assert.equal((await request("/api/control", { ...body, volume: 101 }, browser)).status, 400);
  });
  await t.test("live synchronization is scoped to the owner and a capable USB agent", async () => {
    const own = DB.sqlite.prepare("SELECT id FROM devices WHERE token=?").get(sha(Buffer.from(bearer.Authorization.slice(7))));
    const body = { deviceId: own.id, action: "liveStart", token: "injected", endpoint: "ws://untrusted.test" };
    assert.equal((await request("/api/control", body, browser)).status, 409);
    await value(await request("/api/agent/poll", { status: { connected: true, transport: "usb", live: { capable: true } } }, bearer));
    assert.equal((await request("/api/control", body, bobBrowser)).status, 409);
    const session = await value(await request("/api/control", body, browser));
    assert.match(session.live.token, /^[a-f0-9]{48}$/);
    assert.equal(session.live.endpoint, "ws://127.0.0.1:18769/bottle");
    assert.deepEqual([session.live.width, session.live.height, session.live.fps], [800, 1280, 24]);
    const job = (await value(await request("/api/agent/poll", { status: { connected: true, transport: "usb" } }, bearer))).job;
    assert.equal(job.payload.token, session.live.token);
    assert.ok(job.payload.expires > Date.now()/1000 && job.payload.expires <= Date.now()/1000 + 91);
    assert.equal(job.action, "liveStart");
    assert.equal((await request("/api/agent/ack", { id: job.id, ok: true, result: { live: { state: "waiting" } } }, secondBearer)).status, 404);
    await value(await request("/api/agent/ack", { id: job.id, ok: true, result: { live: { state: "waiting" } } }, bearer));
    const history = await value(await request("/api/library", undefined, alice));
    assert.ok(!JSON.stringify(history).includes(session.live.token), "one-use live capability must not appear in library history");
  });
  await t.test("device task lease expiry retries three times then permits a new operation", async () => {
    const ownDevice = DB.sqlite.prepare("SELECT id FROM devices WHERE token=?").get(sha(Buffer.from(bearer.Authorization.slice(7))));
    const queued = await value(await request("/api/control", { deviceId: ownDevice.id, action: "volume", volume: 40 }, browser));
    for (let attempt = 1; attempt <= 3; attempt++) {
      const job = (await value(await request("/api/agent/poll", { status: { connected: true } }, bearer))).job;
      assert.equal(job.id, queued.id); assert.equal(job.attempts, attempt);
      DB.sqlite.prepare("UPDATE jobs SET lease=? WHERE id=?").run(Date.now()/1000 - 1, job.id);
    }
    assert.equal((await value(await request("/api/agent/poll", { status: { connected: true } }, bearer))).job, null);
    assert.equal(DB.sqlite.prepare("SELECT state FROM jobs WHERE id=?").get(queued.id).state, "error");
    assert.equal((await request("/api/control", { deviceId: ownDevice.id, action: "displaySize", size: "1280x800" }, browser)).status, 202);
    const orientation = (await value(await request("/api/agent/poll", { status: { connected: true, display: { available: true, size: "800x1280" } } }, bearer))).job;
    assert.equal(orientation.action, "displaySize"); assert.equal(orientation.payload.size, "1280x800");
    assert.equal((await request("/api/agent/ack", { id: orientation.id, ok: true, result: { size: "1280x800" } }, bearer)).status, 200);
  });
  await t.test("delete and restore retain backups while acknowledging exact membership", async () => {
    const ownDevice = DB.sqlite.prepare("SELECT id FROM devices WHERE token=?").get(sha(Buffer.from(bearer.Authorization.slice(7))));
    const managed = await value(await request("/api/delete", { mediaIds: [mediaId], deviceId: ownDevice.id }, browser));
    pendingDelete = managed.job.id;
    const job = (await value(await request("/api/agent/poll", { status: { connected: true } }, bearer))).job;
    assert.equal(job.action, "delete");
    assert.equal((await request("/api/agent/ack", { id: job.id, ok: true, result: { completedIds: ["f".repeat(32)] } }, bearer)).status, 400);
    assert.equal((await request("/api/agent/ack", { id: job.id, ok: true, result: { completedIds: [mediaId] } }, bearer)).status, 200);
    assert.equal((await value(await request("/api/library", undefined, alice))).trash[0].state, "deleted");
    assert.equal((await request(`/api/media/${mediaId}/video`, undefined, bearer)).status, 403);
    assert.equal((await request("/api/restore", { mediaIds: [mediaId] }, browser)).status, 200);
    assert.equal((await value(await request("/api/library", undefined, alice))).media[0].state, "ready");
    // An old durable acknowledgement must never put newly restored media back into trash.
    assert.equal((await request("/api/agent/ack", { id: pendingDelete, ok: true, result: { completedIds: [mediaId] } }, bearer)).status, 200);
    assert.equal((await value(await request("/api/library", undefined, alice))).media[0].state, "ready");
  });
  await t.test("expired processing leases retry at most three times", async () => {
    const uploaded = await value(await raw("/api/upload", Buffer.from("second-input"), { ...browser, "X-File-Name": "second.mp4" }));
    const first = (await value(await request("/api/agent/prepare", {}, bearer))).work;
    DB.sqlite.prepare("UPDATE media SET prepare_until=? WHERE id=?").run(Date.now()/1000 - 1, uploaded.id);
    const second = (await value(await request("/api/agent/prepare", {}, secondBearer))).work;
    assert.notEqual(second.lease, first.lease);
    assert.equal((await request("/api/agent/prepare-complete", { id: uploaded.id, lease: first.lease, error: "failed" }, bearer)).status, 409);
    DB.sqlite.prepare("UPDATE media SET prepare_until=?,prepare_attempts=3 WHERE id=?").run(Date.now()/1000 - 1, uploaded.id);
    assert.equal((await value(await request("/api/agent/prepare", {}, bearer))).work, null);
    assert.equal(DB.sqlite.prepare("SELECT state FROM media WHERE id=?").get(uploaded.id).state, "error");
  });
  await t.test("100-item delete acknowledgements fit D1 bind and query limits", async () => {
    const ownDevice = DB.sqlite.prepare("SELECT id FROM devices WHERE token=?").get(sha(Buffer.from(bearer.Authorization.slice(7))));
    const fixtureIds = Array.from({ length: 100 }, () => randomBytes(16).toString("hex"));
    for (const id of fixtureIds) DB.sqlite.prepare("INSERT INTO media(id,owner,title,original,kind,state,created,sha256) VALUES(?,?,?,?,?,?,?,?)").run(id, "alice", "batch-fixture", "batch.mp4", "video", "ready", Date.now()/1000, "a".repeat(64));
    const response = await request("/api/delete", { mediaIds: fixtureIds, deviceId: ownDevice.id }, browser);
    assert.equal(response.status, 200);
    const job = (await value(await request("/api/agent/poll", { status: { connected: true } }, bearer))).job;
    assert.equal(job.payload.entries.length, 100);
    assert.equal((await request("/api/agent/ack", { id: job.id, ok: true, result: { completedIds: fixtureIds } }, bearer)).status, 200);
    assert.equal(DB.sqlite.prepare("SELECT count(*) AS count FROM media WHERE title='batch-fixture' AND state='deleted'").get().count, 100);
    assert.equal((await request("/api/restore", { mediaIds: fixtureIds }, browser)).status, 200);
    assert.equal(DB.sqlite.prepare("SELECT count(*) AS count FROM media WHERE title='batch-fixture' AND state='ready'").get().count, 100);
    DB.sqlite.prepare("DELETE FROM media WHERE title='batch-fixture'").run();
  });
  await t.test("revoking during a streamed prepared upload cannot accept its artifact", async () => {
    const uploaded = await value(await raw("/api/upload", Buffer.from("third-input"), { ...browser, "X-File-Name": "third.mp4" }));
    const claim = (await value(await request("/api/agent/prepare", {}, bearer))).work;
    BUCKET.onPut = () => DB.sqlite.prepare("UPDATE media SET prepare_lease='' WHERE id=?").run(uploaded.id);
    const bytes = Buffer.from("late-prepared");
    assert.equal((await raw(`/api/agent/prepared/${uploaded.id}/video`, bytes, { ...bearer, "X-Prepare-Lease": claim.lease, "X-File-Sha256": sha(bytes) })).status, 409);
    assert.equal(DB.sqlite.prepare("SELECT count(*) AS count FROM prepare_artifacts WHERE media=?").get(uploaded.id).count, 0);
    DB.sqlite.prepare("UPDATE media SET prepare_until=0 WHERE id=?").run(uploaded.id);
    const retry = (await value(await request("/api/agent/prepare", {}, bearer))).work;
    assert.equal(retry.id, uploaded.id);
    const failure = { id: uploaded.id, lease: retry.lease, error: "测试素材无法解码" };
    assert.equal((await request("/api/agent/prepare-complete", failure, bearer)).status, 200);
    assert.equal((await request("/api/agent/prepare-complete", failure, bearer)).status, 200);
  });
  await t.test("interrupted originals release their quota reservation and show a failure", async () => {
    const response = await raw("/api/upload", Buffer.from("short"), { ...browser, "X-File-Name": "interrupted.mp4", "Content-Length": "99" });
    assert.equal(response.status, 400);
    const row = DB.sqlite.prepare("SELECT bytes,state,original_key FROM media WHERE original='interrupted.mp4'").get();
    assert.equal(row.bytes, 0); assert.equal(row.state, "error"); assert.equal(row.original_key, "");
  });
  await t.test("pair brute force is limited without emitting credential details", async () => {
    const statuses = [];
    for (let i = 0; i < 21; i++) statuses.push((await request("/api/agent/pair", { code: "invalid" }, { "CF-Connecting-IP": "192.0.2.7" })).status);
    assert.equal(statuses.at(-1), 429);
  });
  await t.test("expired pairing codes cannot be claimed", async () => {
    const pair = await value(await request("/api/pair", {}, browser));
    DB.sqlite.prepare("UPDATE pair_codes SET expires=? WHERE owner=?").run(Date.now()/1000 - 1, "alice");
    assert.equal((await request("/api/agent/pair", { code: pair.code }, { "CF-Connecting-IP": "192.0.2.8" })).status, 400);
  });
  await t.test("release upload is absent by default and verifies streamed SHA-256", async () => {
    const bytes = Buffer.from("small-release-fixture");
    assert.equal((await raw("/api/release/connector", bytes, {})).status, 404);
    env.RELEASE_UPLOAD_TOKEN = randomBytes(32).toString("hex");
    const headers = { Authorization: `Bearer ${env.RELEASE_UPLOAD_TOKEN}`, "X-File-Sha256": sha(bytes) };
    assert.equal((await raw("/api/release/connector", bytes, { ...headers, Authorization: "Bearer wrong" })).status, 401);
    assert.equal((await raw("/api/release/connector", bytes, headers)).status, 200);
    const download = await request("/downloads/GuangfanConnector.zip");
    assert.equal(download.status, 200); assert.equal(download.headers.get("X-File-Sha256"), sha(bytes));
    assert.equal(await download.text(), bytes.toString());
    delete env.RELEASE_UPLOAD_TOKEN;
  });
  await t.test("unpair revokes the agent without leaking another account's device", async () => {
    const ownDevice = DB.sqlite.prepare("SELECT id FROM devices WHERE token=?").get(sha(Buffer.from(bearer.Authorization.slice(7))));
    assert.equal((await request("/api/unpair", { deviceId: ownDevice.id }, bobBrowser)).status, 404);
    assert.equal((await request("/api/unpair", { deviceId: ownDevice.id }, browser)).status, 200);
    assert.equal((await request("/api/agent/poll", { status: {} }, bearer)).status, 401);
  });
  DB.sqlite.close();
});
