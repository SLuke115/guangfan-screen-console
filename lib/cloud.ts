/** Tenant-scoped Cloudflare D1/R2 service. No files or credentials are public. */
export type CloudEnvironment = { DB?: D1Database; BUCKET?: R2Bucket; RELEASE_UPLOAD_TOKEN?: string };
type Row = Record<string, unknown>;
type Account = { owner: string; csrf: string; name: string; email: string };
type Device = { id: string; owner: string; name: string; seen: number; status: string };
type Media = {
  id: string; owner: string; title: string; original: string; kind: string;
  state: string; sha256: string; width: number; height: number; bytes: number;
  protected: number; legacy_remote: string; previous_state: string;
  original_key: string; prepared_key: string; thumb_key: string;
  prepare_device: string; prepare_lease: string; prepare_until: number;
};
type Job = { id: string; owner: string; device: string; action: string; media: string; state: string; payload: string; result: string; lease: number; attempts: number };
type Artifact = { object_key: string; sha256: string; bytes: number; kind: string };
export const TRIAL_MAX_UPLOAD = 90 * 1024 * 1024;
export const IMAGE_MAX_UPLOAD = 30 * 1024 * 1024;
export const ACCOUNT_QUOTA = 2 * 1024 * 1024 * 1024;
export const MAX_PROCESSING = 20;
const PREPARE_SECONDS = 3600;
const JOB_SECONDS = 900;
const TOKEN_SECONDS = 90 * 86400;
const MAX_ATTEMPTS = 3;
const ACTIVE = ["ready", "error", "processing", "receiving"];
const TRASH = ["deleted", "deleting", "delete_error", "restoring", "restore_error"];
const FILE_READY = ["ready", ...TRASH];
const ID = /^[a-f0-9]{32}$/;
const HASH = /^[a-f0-9]{64}$/;
const LEASE = /^[a-f0-9]{48}$/;
const limits = { videoBytes: TRIAL_MAX_UPLOAD, imageBytes: IMAGE_MAX_UPLOAD, accountBytes: ACCOUNT_QUOTA, maxProcessing: MAX_PROCESSING, maxDuration: 600 };

class HttpError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
function fail(status: number, message: string): never { throw new HttpError(status, message); }
function random(bytes = 16): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map(v => v.toString(16).padStart(2, "0")).join("");
}
async function digest(value: string): Promise<string> {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value)))].map(v => v.toString(16).padStart(2, "0")).join("");
}
function equal(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let difference = 0;
  for (let i = 0; i < a.length; i++) difference |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return difference === 0;
}
function json(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), { status, headers: {
    "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer",
  } });
}
function object(value: unknown): value is Row { return typeof value === "object" && value !== null && !Array.isArray(value); }
function parseObject(value: string): Row {
  try { const result = JSON.parse(value); return object(result) ? result : {}; } catch { return {}; }
}
function cleanMessage(value: unknown, fallback: string): string {
  return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 500) || fallback : fallback;
}
function ids(value: unknown): string[] {
  if (!Array.isArray(value) || value.length < 1 || value.length > 100 || value.some(v => typeof v !== "string" || !ID.test(v)) || new Set(value).size !== value.length)
    fail(400, "每批请选择 1–100 项不同的素材");
  return value as string[];
}
function placeholders(values: unknown[]): string { return values.map(() => "?").join(","); }
function int(value: unknown, fallback: number, minimum: number, maximum: number, message: string): number {
  const selected = value === undefined ? fallback : value;
  if (typeof selected !== "number" || !Number.isInteger(selected) || selected < minimum || selected > maximum) fail(400, message);
  return selected;
}
function boolean(value: unknown, fallback: boolean): boolean {
  if (value === undefined) return fallback;
  if (typeof value !== "boolean") fail(400, "循环设置无效");
  return value;
}
function contentLength(request: Request, maximum: number): number {
  const raw = request.headers.get("Content-Length") || "";
  const length = /^\d+$/.test(raw) ? Number(raw) : NaN;
  if (!Number.isSafeInteger(length) || length <= 0 || length > maximum || !request.body) fail(413, "文件为空或超过上传限制");
  return length;
}
async function readJson(request: Request): Promise<Row> {
  if (!(request.headers.get("Content-Type") || "").toLowerCase().startsWith("application/json")) fail(400, "请求格式无效");
  const length = request.headers.get("Content-Length");
  if (length && (!/^\d+$/.test(length) || Number(length) > 32768)) fail(413, "请求数据过大");
  // JSON bodies are small, explicitly bounded even when Content-Length is absent.
  if (!request.body) fail(400, "请求格式无效");
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const next = await reader.read();
    if (next.done) break;
    total += next.value.byteLength;
    if (total > 32768) { await reader.cancel(); fail(413, "请求数据过大"); }
    chunks.push(next.value);
  }
  const data = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) { data.set(chunk, offset); offset += chunk.byteLength; }
  try { const value: unknown = JSON.parse(new TextDecoder().decode(data)); if (object(value)) return value; } catch { /* Return a bounded public error. */ }
  fail(400, "请求格式无效");
}

class CloudService {
  constructor(private db: D1Database, private bucket: R2Bucket, private request: Request, private now = Date.now() / 1000) {}
  statement(sql: string, values: unknown[] = []) { return this.db.prepare(sql).bind(...values); }
  async one<T>(sql: string, values: unknown[] = []): Promise<T | null> { return this.statement(sql, values).first<T>(); }
  async rows<T>(sql: string, values: unknown[] = []): Promise<T[]> { return (await this.statement(sql, values).all<T>()).results; }
  async run(sql: string, values: unknown[] = []) { return this.statement(sql, values).run(); }

  async account(mutate = false): Promise<Account> {
    const owner = this.request.headers.get("oai-authenticated-user-id");
    const email = this.request.headers.get("oai-authenticated-user-email");
    if (!owner || !email || owner.length > 256 || email.length > 320) fail(401, "请使用 ChatGPT 账号登录");
    let name = email;
    if (this.request.headers.get("oai-authenticated-user-full-name-encoding") === "percent-encoded-utf-8") {
      try { name = decodeURIComponent(this.request.headers.get("oai-authenticated-user-full-name") || "") || email; } catch { /* Email remains the display fallback. */ }
    }
    const account = await this.one<Account>(
      "INSERT INTO accounts(owner,email,name,csrf,created) VALUES(?,?,?,?,?) ON CONFLICT(owner) DO UPDATE SET email=excluded.email,name=excluded.name RETURNING owner,email,name,csrf",
      [owner, email, name.slice(0, 200), random(24), this.now]);
    if (!account) fail(503, "账号服务暂时不可用");
    if (mutate) {
      const origin = this.request.headers.get("Origin");
      if (origin !== new URL(this.request.url).origin) fail(403, "请求来源无效，请刷新页面");
      if (!equal(this.request.headers.get("X-CSRF-Token") || "", account.csrf)) fail(403, "页面验证已过期，请刷新页面");
    }
    return account;
  }

  async agent(): Promise<Device> {
    const authorization = this.request.headers.get("Authorization") || "";
    if (!/^Bearer [a-f0-9]{80}$/.test(authorization)) fail(401, "连接助手尚未配对，或已解除绑定");
    const device = await this.one<Device>("SELECT * FROM devices WHERE token=? AND token_expires>?", [await digest(authorization.slice(7)), this.now]);
    if (!device) fail(401, "连接助手尚未配对、绑定已失效，或已解除绑定");
    return device;
  }

  async rate(category: string, principal: string, maximum: number, window = 600) {
    const key = await digest(category + ":" + principal);
    await this.run("DELETE FROM rate_limits WHERE expires<?", [this.now]);
    const row = await this.one<{ count: number }>(
      "INSERT INTO rate_limits(key,count,expires) VALUES(?,1,?) ON CONFLICT(key) DO UPDATE SET count=CASE WHEN rate_limits.expires<=? THEN 1 ELSE rate_limits.count+1 END,expires=CASE WHEN rate_limits.expires<=? THEN excluded.expires ELSE rate_limits.expires END RETURNING count",
      [key, this.now + window, this.now, this.now]);
    if (!row || row.count > maximum) fail(429, "操作过于频繁，请稍后再试");
  }

  entry(row: Media) {
    return { id: row.id, kind: row.kind, sha256: row.sha256,
      download: `/api/media/${row.id}/${row.kind === "image" ? "image" : "video"}`,
      legacyRemote: row.legacy_remote, width: row.width, height: row.height };
  }
  status(body: Row): Row {
    const status = body.status ?? {};
    // A complete 100-item board playlist must fit without hiding its order.
    if (!object(status) || JSON.stringify(status).length > 16000) fail(400, "状态数据无效");
    return status;
  }
  async checkedDevice(owner: string, identity: unknown): Promise<Device> {
    if (typeof identity !== "string" || !ID.test(identity)) fail(400, "请先绑定并连接设备");
    const device = await this.one<Device>("SELECT * FROM devices WHERE id=? AND owner=? AND token_expires>?", [identity, owner, this.now]);
    if (!device || this.now - device.seen >= 20 || parseObject(device.status).connected !== true) fail(409, "连接助手或 USB 设备离线，请先连接");
    if (await this.one("SELECT id FROM jobs WHERE owner=? AND device=? AND state IN ('queued','running')", [owner, identity])) fail(409, "上一项任务尚未完成，请稍等");
    return device;
  }

  async library(account: Account): Promise<Response> {
    // Broken incoming connections and repeatedly expired helpers become visible failures.
    await this.run("UPDATE media SET state='error',error='上传中断，请重新上传',bytes=0 WHERE owner=? AND state='receiving' AND created<?", [account.owner, this.now - 3600]);
    await this.expirePreparation(account.owner);
    const [records, devices, jobs, usage] = await Promise.all([
      this.rows<Row>("SELECT id,title,kind,detail,original,state,progress,error,bytes,duration,width,height,protected,legacy_remote,created,deleted_at FROM media WHERE owner=? ORDER BY created DESC", [account.owner]),
      this.rows<Device>("SELECT id,name,seen,status FROM devices WHERE owner=?", [account.owner]),
      this.rows<Job>("SELECT id,device,action,media,state,result FROM jobs WHERE owner=? ORDER BY created DESC LIMIT 10", [account.owner]),
      this.one<{ bytes: number; processing: number }>("SELECT coalesce(sum(bytes),0) AS bytes,coalesce(sum(CASE WHEN state IN ('receiving','processing') THEN 1 ELSE 0 END),0) AS processing FROM media WHERE owner=?", [account.owner]),
    ]);
    return json({ media: records.filter(row => ACTIVE.includes(String(row.state))),
      trash: records.filter(row => TRASH.includes(String(row.state))).sort((a,b) => Number(b.deleted_at || b.created) - Number(a.deleted_at || a.created)),
      devices: devices.map(device => ({ ...device, online: this.now - device.seen < 20, status: parseObject(device.status) })),
      jobs: jobs.map(job => ({ ...job, result: parseObject(job.result) })),
      usage: { bytes: usage?.bytes ?? 0, maxBytes: ACCOUNT_QUOTA, processing: usage?.processing ?? 0 }, limits });
  }

  async upload(account: Account): Promise<Response> {
    await this.rate("upload", account.owner, 60);
    const length = contentLength(this.request, TRIAL_MAX_UPLOAD);
    let name: string;
    try { name = decodeURIComponent(this.request.headers.get("X-File-Name") || ""); } catch { fail(400, "文件名称无效"); }
    if (!name || name.length > 240 || /[\u0000-\u001f\u007f/\\]/.test(name)) fail(400, "文件名称无效");
    const suffix = /\.[^.]+$/.exec(name)?.[0].toLowerCase();
    if (!suffix || ![".mp4", ".mov", ".webm", ".jpg", ".jpeg", ".png", ".webp"].includes(suffix)) fail(400, "支持 MP4、MOV、WebM 视频和 JPG、PNG、WebP 图片");
    const kind = [".jpg", ".jpeg", ".png", ".webp"].includes(suffix) ? "image" : "video";
    if (kind === "image" && length > IMAGE_MAX_UPLOAD) fail(413, "请选择 30 MB 以内的图片");
    const size = this.request.headers.get("X-Output-Size") || "800x1280";
    if (!["800x1280", "1280x800"].includes(size)) fail(400, "输出尺寸仅支持 800×1280 或 1280×800");
    const [width, height] = size.split("x").map(Number);
    const identity = random();
    const key = `${await digest(account.owner)}/${identity}/original`;
    // A single conditional INSERT serializes quota reservations across isolates.
    const reserve = await this.run(
      "INSERT INTO media(id,owner,title,original,kind,state,bytes,created,width,height,original_key) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE (SELECT coalesce(sum(bytes),0) FROM media WHERE owner=?)+?<=? AND (SELECT count(*) FROM media WHERE owner=? AND state IN ('receiving','processing'))<?",
      [identity, account.owner, name.slice(0, -suffix.length), name, kind, "receiving", length, this.now, width, height, key, account.owner, length, ACCOUNT_QUOTA, account.owner, MAX_PROCESSING]);
    if (reserve.meta.changes !== 1) fail(409, "账号原文件容量已达 2 GB，或处理队列已满（最多 20 项）");
    try {
      // R2 consumes the incoming body directly; no 90 MB ArrayBuffer is created.
      const stored = await this.bucket.put(key, this.request.body, { httpMetadata: { contentType: "application/octet-stream" } });
      if (!stored || stored.size !== length) fail(400, "上传中断或文件长度不匹配，请重新上传");
      const result = await this.run("UPDATE media SET state='processing',progress=0 WHERE id=? AND owner=? AND state='receiving'", [identity, account.owner]);
      if (result.meta.changes !== 1) fail(409, "上传状态已过期，请重新上传");
      return json({ id: identity, state: "processing" }, 202);
    } catch (error) {
      await this.bucket.delete(key).catch(() => undefined);
      await this.run("UPDATE media SET state='error',error='上传中断，请重新上传',bytes=0,original_key='' WHERE id=? AND owner=? AND state='receiving'", [identity, account.owner]);
      if (error instanceof HttpError) throw error;
      fail(400, "上传中断，请重新上传");
    }
  }

  async pairCode(account: Account): Promise<Response> {
    await this.rate("pair-code", account.owner, 20);
    const code = random().toUpperCase();
    await this.run("INSERT INTO pair_codes(code,owner,expires) VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET code=excluded.code,expires=excluded.expires", [await digest(code), account.owner, this.now + 600]);
    return json({ code, expiresIn: 600 });
  }

  async pairAgent(body: Row): Promise<Response> {
    await this.rate("pair-attempt", this.request.headers.get("CF-Connecting-IP") || "anonymous", 20);
    const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
    if (!/^[A-F0-9]{32}$/.test(code)) fail(400, "配对码无效或已过期");
    const codeHash = await digest(code);
    const token = random(40), identity = random();
    const name = cleanMessage(body.name, "USB 显示屏").slice(0, 80);
    // D1 batch is a transaction: only one concurrent claimant can consume a code.
    const results = await this.db.batch([
      this.statement("INSERT INTO devices(id,owner,name,token,token_expires) SELECT ?,owner,?,?,? FROM pair_codes WHERE code=? AND expires>?", [identity, name, await digest(token), this.now + TOKEN_SECONDS, codeHash, this.now]),
      this.statement("DELETE FROM pair_codes WHERE code=? AND EXISTS(SELECT 1 FROM devices WHERE id=?)", [codeHash, identity]),
    ]);
    if (results[0].meta.changes !== 1) fail(400, "配对码无效或已过期");
    return json({ deviceId: identity, device: identity, token, expiresIn: TOKEN_SECONDS });
  }

  async expirePreparation(owner: string) {
    await this.run("UPDATE media SET state='error',error='连接助手处理超时，请删除后重新上传',prepare_device='',prepare_lease='',prepare_until=0 WHERE owner=? AND state='processing' AND prepare_until<? AND prepare_attempts>=?", [owner, this.now, MAX_ATTEMPTS]);
    await this.cleanStaging(owner);
  }

  async cleanStaging(owner: string) {
    // Only obsolete lease artifacts are removed; ready media and trash keep their backups.
    const stale = await this.rows<{ id: string; object_key: string }>(
      "SELECT a.id,a.object_key FROM prepare_artifacts a JOIN media m ON m.id=a.media AND m.owner=a.owner WHERE a.owner=? AND a.object_key<>m.prepared_key AND a.object_key<>m.thumb_key AND (a.lease<>m.prepare_lease OR m.state='error') LIMIT 60", [owner]);
    if (!stale.length) return;
    try {
      await this.bucket.delete(stale.map(item => item.object_key));
      await this.run("DELETE FROM prepare_artifacts WHERE owner=? AND id IN (SELECT value FROM json_each(?))", [owner, JSON.stringify(stale.map(item => item.id))]);
    } catch { /* A transient cleanup failure must not lose a processing task. */ }
  }

  async prepare(device: Device): Promise<Response> {
    await this.rate("prepare", device.id, 600);
    await this.expirePreparation(device.owner);
    const lease = random(24);
    const row = await this.one<Media>(
      "UPDATE media SET prepare_device=?,prepare_lease=?,prepare_until=?,prepare_attempts=prepare_attempts+1,progress=10 WHERE id=(SELECT id FROM media WHERE owner=? AND state='processing' AND prepare_until<=? AND prepare_attempts<? ORDER BY created LIMIT 1) AND owner=? AND state='processing' AND prepare_until<=? AND EXISTS(SELECT 1 FROM devices WHERE id=? AND owner=? AND token_expires>?) RETURNING *",
      [device.id, lease, this.now + PREPARE_SECONDS, device.owner, this.now, MAX_ATTEMPTS, device.owner, this.now, device.id, device.owner, this.now]);
    if (!row) return json({ work: null });
    await this.cleanStaging(device.owner);
    return json({ work: { id: row.id, lease, kind: row.kind, originalName: row.original,
      inputUrl: `/api/media/${row.id}/original`, bytes: row.bytes, width: row.width, height: row.height, leaseSeconds: PREPARE_SECONDS } });
  }

  async currentPreparation(device: Device, identity: string, lease: unknown): Promise<Media> {
    if (!ID.test(identity) || typeof lease !== "string" || !LEASE.test(lease)) fail(400, "处理租约无效");
    const media = await this.one<Media>("SELECT * FROM media WHERE id=? AND owner=?", [identity, device.owner]);
    if (!media) fail(404, "素材不存在");
    if (media.state !== "processing" || media.prepare_device !== device.id || media.prepare_lease !== lease || media.prepare_until <= this.now) fail(409, "素材处理租约已失效，请重新领取");
    return media;
  }

  async prepared(device: Device, identity: string, kind: string): Promise<Response> {
    const lease = this.request.headers.get("X-Prepare-Lease");
    const row = await this.currentPreparation(device, identity, lease);
    if (kind !== "thumb" && kind !== row.kind) fail(400, "处理文件类型不匹配");
    const hash = (this.request.headers.get("X-File-Sha256") || "").toLowerCase();
    if (!HASH.test(hash)) fail(400, "文件 SHA-256 校验值无效");
    const length = contentLength(this.request, kind === "thumb" ? 5 * 1024 * 1024 : kind === "image" ? IMAGE_MAX_UPLOAD : TRIAL_MAX_UPLOAD);
    const old = await this.one<Artifact>("SELECT * FROM prepare_artifacts WHERE media=? AND owner=? AND lease=? AND kind=?", [identity, device.owner, lease, kind]);
    const key = `${await digest(device.owner)}/${identity}/prepared/${lease}/${kind}/${random()}`;
    let stored: R2Object | null;
    try {
      // R2 verifies this checksum while consuming the stream and rejects corruption.
      stored = await this.bucket.put(key, this.request.body, { sha256: hash,
        httpMetadata: { contentType: kind === "thumb" ? "image/jpeg" : kind === "image" ? "image/png" : "video/mp4" } });
      if (!stored || stored.size !== length) fail(400, "处理文件长度不匹配");
    } catch {
      await this.bucket.delete(key).catch(() => undefined);
      fail(400, "处理文件上传失败或 SHA-256 不匹配");
    }
    const accepted = await this.run(
      "INSERT INTO prepare_artifacts(id,media,owner,lease,kind,object_key,sha256,bytes,created) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM media WHERE id=? AND owner=? AND state='processing' AND prepare_device=? AND prepare_lease=? AND prepare_until>?) AND EXISTS(SELECT 1 FROM devices WHERE id=? AND owner=? AND token_expires>?) ON CONFLICT(media,lease,kind) DO UPDATE SET object_key=excluded.object_key,sha256=excluded.sha256,bytes=excluded.bytes,created=excluded.created",
      [random(), identity, device.owner, lease, kind, key, hash, length, this.now, identity, device.owner, device.id, lease, Date.now()/1000, device.id, device.owner, Date.now()/1000]);
    if (accepted.meta.changes !== 1) { await this.bucket.delete(key); fail(409, "处理租约已失效，请重新领取"); }
    if (old && old.object_key !== key) await this.bucket.delete(old.object_key).catch(() => undefined);
    return json({ ok: true, sha256: hash, bytes: length });
  }

  async complete(device: Device, body: Row): Promise<Response> {
    const identity = typeof body.id === "string" ? body.id : "";
    if (!ID.test(identity) || typeof body.lease !== "string" || !LEASE.test(body.lease)) fail(400, "处理租约无效");
    const previous = await this.one<Media>("SELECT * FROM media WHERE id=? AND owner=?", [identity, device.owner]);
    if (!previous) fail(404, "素材不存在");
    if (previous.prepare_lease === body.lease && previous.prepare_device === device.id) {
      if (previous.state === "ready" && typeof body.sha256 === "string" && previous.sha256 === body.sha256.toLowerCase() && previous.width === body.width && previous.height === body.height) return json({ ok: true, state: "ready" });
      if (previous.state === "error" && body.error !== undefined) return json({ ok: true, state: "error" });
    }
    const row = await this.currentPreparation(device, identity, body.lease);
    if (body.error !== undefined) {
      const result = await this.run("UPDATE media SET state='error',error=?,progress=0,prepare_until=0 WHERE id=? AND owner=? AND state='processing' AND prepare_device=? AND prepare_lease=? AND prepare_until>?", [cleanMessage(body.error, "素材处理失败"), identity, device.owner, device.id, body.lease, this.now]);
      if (result.meta.changes !== 1) fail(409, "处理租约已失效");
      await this.cleanStaging(device.owner);
      return json({ ok: true, state: "error" });
    }
    const hash = typeof body.sha256 === "string" ? body.sha256.toLowerCase() : "";
    if (!HASH.test(hash) || body.width !== row.width || body.height !== row.height || !["800x1280", "1280x800"].includes(`${body.width}x${body.height}`)) fail(400, "处理结果的尺寸或校验值无效");
    if (typeof body.duration !== "number" || !Number.isFinite(body.duration) || body.duration < 0 || body.duration > 600 || (row.kind === "video" && body.duration <= 0)) fail(400, "视频最长支持 10 分钟");
    const artifacts = await this.rows<Artifact>("SELECT * FROM prepare_artifacts WHERE media=? AND owner=? AND lease=?", [identity, device.owner, body.lease]);
    const output = artifacts.find(item => item.kind === row.kind), thumb = artifacts.find(item => item.kind === "thumb");
    if (!output || !thumb || output.sha256 !== hash) fail(409, "处理结果或缩略图尚未上传完成");
    const heads = await Promise.all([this.bucket.head(output.object_key), this.bucket.head(thumb.object_key)]);
    if (heads.some((head, i) => !head || head.size !== [output,thumb][i].bytes || !head.checksums.sha256 || !equal([...new Uint8Array(head.checksums.sha256)].map(v => v.toString(16).padStart(2,"0")).join(""), [output,thumb][i].sha256))) fail(409, "处理文件校验失败，请重新上传");
    // Committing pointers is atomic. A newer lease can never reference stale uploads.
    const result = await this.run(
      "UPDATE media SET state='ready',progress=100,error='',sha256=?,duration=?,prepared_key=?,thumb_key=?,detail=?,prepare_until=0 WHERE id=? AND owner=? AND state='processing' AND prepare_device=? AND prepare_lease=? AND prepare_until>? AND EXISTS(SELECT 1 FROM prepare_artifacts WHERE media=? AND owner=? AND lease=? AND kind=? AND object_key=? AND sha256=?) AND EXISTS(SELECT 1 FROM prepare_artifacts WHERE media=? AND owner=? AND lease=? AND kind='thumb' AND object_key=? AND sha256=?) AND EXISTS(SELECT 1 FROM devices WHERE id=? AND owner=? AND token_expires>?)",
      [hash, body.duration, output.object_key, thumb.object_key, `${row.width} × ${row.height}${row.kind === "video" ? " · " + Math.round(body.duration) + " 秒" : ""}`, identity, device.owner, device.id, body.lease, Date.now()/1000, identity, device.owner, body.lease, row.kind, output.object_key, hash, identity, device.owner, body.lease, thumb.object_key, thumb.sha256, device.id, device.owner, Date.now()/1000]);
    if (result.meta.changes !== 1) fail(409, "处理租约或文件已更新，请重新领取");
    return json({ ok: true, state: "ready" });
  }

  async control(account: Account, body: Row): Promise<Response> {
    await this.rate("control", account.owner, 120);
    const action = body.action;
    if (typeof action !== "string" || !["play", "image", "playlist", "pause", "resume", "stop", "volume", "loop", "loopGap", "refresh", "displaySize", "liveStart"].includes(action)) fail(400, "不支持该操作");
    const device = await this.checkedDevice(account.owner, body.deviceId);
    const payload: Row = {};
    let selected: Media[] = [], mediaId = "";
    if (action === "play" || action === "image") {
      if (typeof body.mediaId !== "string" || !ID.test(body.mediaId)) fail(400, "请选择有效素材");
      const row = await this.one<Media>("SELECT * FROM media WHERE id=? AND owner=? AND state='ready' AND kind=?", [body.mediaId, account.owner, action === "image" ? "image" : "video"]);
      if (!row) fail(400, "请选择已处理完成的有效素材");
      selected = [row]; mediaId = row.id;
    } else if (action === "playlist") {
      if (body.mediaIds === undefined) selected = await this.rows<Media>("SELECT * FROM media WHERE owner=? AND state='ready' AND kind='video' ORDER BY created DESC LIMIT 101", [account.owner]);
      else {
        const identities = ids(body.mediaIds);
        const rows = await this.rows<Media>("SELECT * FROM media WHERE owner=? AND state='ready' AND kind='video' AND id IN (SELECT value FROM json_each(?))", [account.owner, JSON.stringify(identities)]);
        if (rows.length !== identities.length) fail(400, "播放列表包含不可用的视频");
        selected = identities.map(id => rows.find(row => row.id === id)!);
      }
      if (!selected.length || selected.length > 100) fail(400, "轮播列表请选择 1–100 段视频");
    }
    if (selected.length) payload.entries = selected.map(row => this.entry(row));
    if (["volume", "play", "playlist"].includes(action)) payload.volume = int(body.volume, 25, 0, 100, "音量范围为 0–100");
    if (["loop", "play", "playlist"].includes(action)) payload.loop = boolean(body.loop, true);
    if (action === "loopGap") payload.seconds = int(body.seconds, -1, 0, 120, "照片停留时间范围为 0–120 秒");
    if (action === "displaySize") {
      if (body.size !== "800x1280" && body.size !== "1280x800") fail(400, "屏幕尺寸仅支持 800×1280 或 1280×800");
      payload.size = body.size;
    }
    if (action === "liveStart") {
      const status = parseObject(device.status);
      if (status.transport !== "usb" || !object(status.live) || status.live.capable !== true)
        fail(409, "当前连接助手尚不支持实时同步，请运行新版 02 号相框连接助手。");
      // A single-use capability travels only from the authenticated owner to
      // their bound agent. It is never a device bearer or a URL parameter.
      Object.assign(payload, { token: random(24), expires: this.now + 90, width: 800, height: 1280, fps: 24, codec: "h264-annexb" });
    }
    const identity = random();
    const selectedIds = selected.map(row => row.id);
    const guard = selectedIds.length ? " AND (SELECT count(*) FROM media WHERE owner=? AND state='ready' AND id IN (SELECT value FROM json_each(?)))=?" : "";
    try {
      const result = await this.run(
        "INSERT INTO jobs(id,owner,device,action,media,state,payload,created) SELECT ?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM devices WHERE id=? AND owner=? AND seen>? AND token_expires>? AND json_extract(status,'$.connected')=1) AND NOT EXISTS(SELECT 1 FROM jobs WHERE device=? AND state IN ('queued','running'))" + guard,
        [identity, account.owner, device.id, action, mediaId, "queued", JSON.stringify(payload), this.now, device.id, account.owner, this.now - 20, this.now, device.id, ...(selectedIds.length ? [account.owner, JSON.stringify(selectedIds), selectedIds.length] : [])]);
      if (result.meta.changes !== 1) fail(409, "设备状态或素材已变更，请刷新后重试");
    } catch (error) {
      if (error instanceof HttpError) throw error;
      if (String(error).includes("UNIQUE")) fail(409, "上一项任务尚未完成，请稍等");
      throw error;
    }
    return json({ id: identity, state: "queued", ...(action === "liveStart" ? {
      live: { token: payload.token, endpoint: "ws://127.0.0.1:18769/bottle", width: 800, height: 1280, fps: 24, expiresIn: 90 },
    } : {}) }, 202);
  }

  async manage(account: Account, body: Row, restoring: boolean): Promise<Response> {
    await this.rate("manage", account.owner, 120);
    const identities = ids(body.mediaIds ?? (body.mediaId ? [body.mediaId] : []));
    const allowed = restoring ? ["deleted", "delete_error", "restore_error"] : ["ready", "error"];
    const records = await this.rows<Media>("SELECT * FROM media WHERE owner=? AND id IN (SELECT value FROM json_each(?))", [account.owner, JSON.stringify(identities)]);
    if (records.length !== identities.length || records.some(row => !allowed.includes(row.state))) fail(409, "素材不存在或正在处理，请刷新后重试");
    if (records.some(row => row.protected)) fail(400, "系统默认图片需要保留");
    // JSON membership is exact: an unrelated owner's payload never authorizes a file.
    const idleGuard = "NOT EXISTS(SELECT 1 FROM jobs j JOIN json_each(j.payload,'$.entries') e WHERE j.owner=media.owner AND j.state IN ('queued','running') AND (j.media=media.id OR json_extract(e.value,'$.id')=media.id))";
    const eligible = `owner=? AND protected=0 AND state IN (${placeholders(allowed)}) AND id IN (SELECT value FROM json_each(?)) AND ${idleGuard}`;
    const eligibleValues = [account.owner, ...allowed, JSON.stringify(identities)];
    const transferable = records.filter(row => HASH.test(row.sha256));
    const requestedDevice = typeof body.deviceId === "string" ? body.deviceId : "";
    const device = requestedDevice && transferable.length ? await this.checkedDevice(account.owner, requestedDevice) : null;
    const jobId = device ? random() : "";
    const action = restoring ? "restore" : "delete";
    const updates = restoring
      ? "state=CASE WHEN sha256<>'' AND ?<>'' THEN 'restoring' ELSE previous_state END,error='',deleted_at=CASE WHEN sha256<>'' AND ?<>'' THEN deleted_at ELSE 0 END"
      : "previous_state=state,state=CASE WHEN sha256<>'' AND ?<>'' THEN 'deleting' ELSE 'deleted' END,error='',deleted_at=?";
    const updateValues = restoring ? [jobId, jobId] : [jobId, this.now];
    if (device) {
      // Reserve the device and change every catalog row in one D1 transaction.
      const results = await this.db.batch([
        this.statement(`INSERT INTO jobs(id,owner,device,action,media,state,payload,created) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT count(*) FROM media WHERE ${eligible})=? AND EXISTS(SELECT 1 FROM devices WHERE id=? AND owner=? AND seen>? AND token_expires>? AND json_extract(status,'$.connected')=1) AND NOT EXISTS(SELECT 1 FROM jobs WHERE device=? AND state IN ('queued','running'))`,
          [jobId, account.owner, device.id, action, "", "queued", JSON.stringify({ entries: transferable.map(row => this.entry(row)) }), this.now, ...eligibleValues, identities.length, device.id, account.owner, this.now - 20, this.now, device.id]),
        this.statement(`UPDATE media SET ${updates} WHERE owner=? AND id IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM jobs WHERE id=? AND owner=? AND state='queued')`, [...updateValues, account.owner, JSON.stringify(identities), jobId, account.owner]),
      ]);
      if (results[0].meta.changes !== 1 || results[1].meta.changes !== identities.length) fail(409, "设备或素材状态已变更，请刷新后重试");
    } else {
      const result = await this.run(`UPDATE media SET ${updates} WHERE owner=? AND id IN (SELECT value FROM json_each(?)) AND (SELECT count(*) FROM media WHERE ${eligible})=?`, [...updateValues, account.owner, JSON.stringify(identities), ...eligibleValues, identities.length]);
      if (result.meta.changes !== identities.length) fail(409, "所选内容有任务正在执行，或状态已变更");
    }
    return json({ ok: true, job: device ? { id: jobId, state: "queued" } : null, mediaIds: identities });
  }

  async acknowledge(device: Device, body: Row, force = false): Promise<Response> {
    if (typeof body.id !== "string" || !ID.test(body.id) || typeof body.ok !== "boolean" || !object(body.result ?? {})) fail(400, "任务反馈无效");
    const result = body.result ?? {};
    if (JSON.stringify(result).length > 16000) fail(400, "任务反馈过大");
    const job = await this.one<Job>("SELECT * FROM jobs WHERE id=? AND owner=? AND device=?", [body.id, device.owner, device.id]);
    if (!job) fail(404, "任务不存在");
    if (["done", "error"].includes(job.state)) return json({ ok: true });
    if (!force && (job.attempts === 0 || !["running", "queued"].includes(job.state))) fail(409, "任务尚未领取");
    const completed = object(result) ? result.completedIds ?? [] : [];
    if (!Array.isArray(completed) || completed.some(id => typeof id !== "string" || !ID.test(id))) fail(400, "文件操作反馈无效");
    const payload = parseObject(job.payload);
    const entries = Array.isArray(payload.entries) ? payload.entries.filter(object) : [];
    if (completed.some(id => !entries.some(entry => entry.id === id))) fail(400, "反馈包含不属于该任务的素材");
    const nonce = random();
    const statements = [this.statement("UPDATE jobs SET state=?,result=?,lease=0,ack_nonce=? WHERE id=? AND owner=? AND device=? AND state IN ('queued','running') AND (?=1 OR EXISTS(SELECT 1 FROM devices WHERE id=? AND owner=? AND token_expires>?))", [body.ok ? "done" : "error", JSON.stringify(result), nonce, job.id, device.owner, device.id, force ? 1 : 0, device.id, device.owner, this.now])];
    if (["delete", "restore"].includes(job.action)) {
      const successState = job.action === "delete" ? "'deleted'" : "previous_state";
      // One UPDATE handles a 100-item acknowledgement within D1 query/bind limits.
      statements.push(this.statement(
        `UPDATE media SET state=CASE WHEN id IN (SELECT value FROM json_each(?)) THEN ${successState} ELSE ? END,error=CASE WHEN id IN (SELECT value FROM json_each(?)) THEN '' ELSE ? END,deleted_at=CASE WHEN ?=1 AND id IN (SELECT value FROM json_each(?)) THEN 0 ELSE deleted_at END WHERE owner=? AND state=? AND id IN (SELECT json_extract(value,'$.id') FROM json_each(?,'$.entries')) AND EXISTS(SELECT 1 FROM jobs WHERE id=? AND owner=? AND device=? AND ack_nonce=?)`,
        [JSON.stringify(completed), job.action === "delete" ? "delete_error" : "restore_error", JSON.stringify(completed), cleanMessage(object(result) ? result.error : undefined, "设备操作未确认，请重试或恢复"), job.action === "restore" ? 1 : 0, JSON.stringify(completed), device.owner, job.action === "delete" ? "deleting" : "restoring", job.payload, job.id, device.owner, device.id, nonce]));
    }
    await this.db.batch(statements);
    return json({ ok: true });
  }

  async poll(device: Device, body: Row): Promise<Response> {
    await this.rate("poll", device.id, 1200);
    const status = this.status(body);
    await this.run("UPDATE devices SET seen=?,status=? WHERE id=? AND owner=?", [this.now, JSON.stringify(status), device.id, device.owner]);
    const expired = await this.rows<Job>("SELECT * FROM jobs WHERE device=? AND owner=? AND state='running' AND lease<? AND attempts>=?", [device.id, device.owner, this.now, MAX_ATTEMPTS]);
    for (const job of expired) await this.acknowledge(device, { id: job.id, ok: false, result: { error: "助手执行超时，请检查 USB 连接后重试" } }, true);
    await this.run("UPDATE jobs SET state='queued',lease=0 WHERE device=? AND owner=? AND state='running' AND lease<? AND attempts<?", [device.id, device.owner, this.now, MAX_ATTEMPTS]);
    const job = await this.one<Job>("UPDATE jobs SET state='running',lease=?,attempts=attempts+1 WHERE id=(SELECT id FROM jobs WHERE device=? AND owner=? AND state='queued' AND attempts<? ORDER BY created LIMIT 1) AND device=? AND owner=? AND state='queued' AND EXISTS(SELECT 1 FROM devices WHERE id=? AND owner=? AND token_expires>?) RETURNING *", [this.now + JOB_SECONDS, device.id, device.owner, MAX_ATTEMPTS, device.id, device.owner, device.id, device.owner, this.now]);
    return json({ job: job ? { ...job, payload: parseObject(job.payload), result: parseObject(job.result) } : null });
  }

  async heartbeat(device: Device, body: Row): Promise<Response> {
    await this.rate("heartbeat", device.id, 1200);
    const status = this.status(body);
    const jobId = typeof body.jobId === "string" && ID.test(body.jobId) ? body.jobId : "";
    await this.db.batch([
      this.statement("UPDATE devices SET seen=?,status=? WHERE id=? AND owner=?", [this.now, JSON.stringify(status), device.id, device.owner]),
      this.statement("UPDATE jobs SET lease=? WHERE id=? AND device=? AND owner=? AND state='running' AND lease>? AND EXISTS(SELECT 1 FROM devices WHERE id=? AND owner=? AND token_expires>?)", [this.now + JOB_SECONDS, jobId, device.id, device.owner, this.now, device.id, device.owner, this.now]),
    ]);
    return json({ ok: true });
  }

  async unpair(account: Account, body: Row): Promise<Response> {
    const identity = typeof body.deviceId === "string" ? body.deviceId : "";
    if (!ID.test(identity)) fail(400, "设备编号无效");
    const device = await this.one<Device>("SELECT * FROM devices WHERE id=? AND owner=?", [identity, account.owner]);
    if (!device) fail(404, "设备不存在");
    // Revoke first, so in-flight uploads and poll claims cannot retain access.
    await this.run("DELETE FROM devices WHERE id=? AND owner=?", [identity, account.owner]);
    const pending = await this.rows<Job>("SELECT * FROM jobs WHERE device=? AND owner=? AND state IN ('queued','running')", [identity, account.owner]);
    for (const job of pending) await this.acknowledge(device, { id: job.id, ok: false, result: { error: "设备已解除绑定" } }, true);
    await this.run("UPDATE media SET prepare_until=0,prepare_device='',prepare_lease='' WHERE owner=? AND state='processing' AND prepare_device=?", [account.owner, identity]);
    return json({ ok: true });
  }

  async file(identity: string, kind: string): Promise<Response> {
    const asAgent = this.request.headers.has("Authorization");
    const device = asAgent ? await this.agent() : null;
    const owner = device ? device.owner : (await this.account()).owner;
    const row = await this.one<Media>("SELECT * FROM media WHERE id=? AND owner=?", [identity, owner]);
    if (!row) fail(404, "素材不存在");
    if (kind !== "original" && !FILE_READY.includes(row.state)) fail(409, "素材尚未处理完成");
    if (kind === "video" && row.kind !== "video" || kind === "image" && row.kind !== "image") fail(404, "素材类型不匹配");
    if (device) {
      if (kind === "original") {
        if (row.state !== "processing" || row.prepare_device !== device.id || row.prepare_until <= this.now) fail(403, "素材没有有效的处理租约");
        const suppliedLease = this.request.headers.get("X-Prepare-Lease");
        if (suppliedLease && suppliedLease !== row.prepare_lease) fail(403, "素材处理租约已更新");
      } else if (row.state !== "ready") {
        const authorized = await this.one("SELECT j.id FROM jobs j JOIN json_each(j.payload,'$.entries') e WHERE j.owner=? AND j.device=? AND j.action IN ('delete','restore') AND j.state='running' AND j.lease>? AND json_extract(e.value,'$.id')=?", [owner, device.id, this.now, identity]);
        if (!authorized) fail(403, "素材没有有效的恢复任务");
      }
    }
    const key = kind === "original" ? row.original_key : kind === "thumb" ? row.thumb_key : row.prepared_key;
    if (!key) fail(404, "文件不存在");
    return this.r2File(key, kind === "original" ? "application/octet-stream" : kind === "thumb" ? "image/jpeg" : kind === "image" ? "image/png" : "video/mp4");
  }

  async r2File(key: string, mime: string, release = false): Promise<Response> {
    const head = await this.bucket.head(key);
    if (!head || head.size <= 0) fail(404, "文件不存在");
    const range = this.request.headers.get("Range");
    let start = 0, end = head.size - 1;
    if (range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      if (!match || (!match[1] && !match[2])) return json({ error: "不支持该文件范围" }, 416);
      if (!match[1]) start = Math.max(0, head.size - Number(match[2]));
      else { start = Number(match[1]); end = match[2] ? Math.min(end, Number(match[2])) : end; }
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start > end || start >= head.size || (!match[1] && Number(match[2]) === 0)) {
        const response = json({ error: "超出文件范围" }, 416); response.headers.set("Content-Range", `bytes */${head.size}`); return response;
      }
    }
    const object = this.request.method === "HEAD" ? null : await this.bucket.get(key, range ? { range: { offset: start, length: end - start + 1 } } : undefined);
    if (this.request.method !== "HEAD" && (!object || !("body" in object))) fail(404, "文件不存在");
    const headers = new Headers({ "Content-Type": mime, "Content-Length": String(end - start + 1), "Accept-Ranges": "bytes",
      "Cache-Control": release ? "public, max-age=300" : "private, no-store", "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer" });
    if (range) headers.set("Content-Range", `bytes ${start}-${end}/${head.size}`);
    if (release) { headers.set("Content-Disposition", 'attachment; filename="GuangfanConnector.zip"'); if (head.customMetadata?.sha256) headers.set("X-File-Sha256", head.customMetadata.sha256); }
    return new Response(object && "body" in object ? object.body : null, { status: range ? 206 : 200, headers });
  }

  async release(token: string | undefined): Promise<Response> {
    if (!token) fail(404, "接口不存在");
    if (token.length < 32 || !equal(this.request.headers.get("Authorization") || "", `Bearer ${token}`)) fail(401, "发布凭证无效");
    const hash = (this.request.headers.get("X-File-Sha256") || "").toLowerCase();
    if (!HASH.test(hash)) fail(400, "文件 SHA-256 校验值无效");
    const length = contentLength(this.request, TRIAL_MAX_UPLOAD);
    const key = "release/GuangfanConnector.zip";
    const stored = await this.bucket.put(key, this.request.body, { sha256: hash, customMetadata: { sha256: hash }, httpMetadata: { contentType: "application/zip", contentDisposition: 'attachment; filename="GuangfanConnector.zip"' } });
    if (!stored || stored.size !== length) fail(400, "助手压缩包长度不匹配");
    return json({ ok: true, bytes: length, sha256: hash, download: "/downloads/GuangfanConnector.zip" });
  }
}

export async function handleCloudRequest(request: Request, environment: CloudEnvironment): Promise<Response> {
  try {
    const path = new URL(request.url).pathname;
    if ((request.method === "GET" || request.method === "HEAD") && path === "/api/health") return json({ app: "guangfan-screen-cloud", demo: false, limits });
    if (!environment.DB || !environment.BUCKET) fail(503, "云端存储尚未就绪，请稍后重试");
    const service = new CloudService(environment.DB, environment.BUCKET, request);
    if (request.method === "GET" || request.method === "HEAD") {
      if (path === "/api/me") { const account = await service.account(); return json({ ...account, limits }); }
      if (path === "/api/library") return await service.library(await service.account());
      const media = /^\/api\/media\/([a-f0-9]{32})\/(video|image|thumb|original)$/.exec(path);
      if (media) return await service.file(media[1], media[2]);
      if (path === "/downloads/GuangfanConnector.zip") return await service.r2File("release/GuangfanConnector.zip", "application/zip", true);
      fail(404, "接口不存在");
    }
    if (path === "/api/release/connector" && ["POST", "PUT"].includes(request.method)) return await service.release(environment.RELEASE_UPLOAD_TOKEN);
    if (request.method !== "POST") fail(405, "不支持该请求方法");
    if (path === "/api/upload") return await service.upload(await service.account(true));
    const prepared = /^\/api\/agent\/prepared\/([a-f0-9]{32})\/(video|image|thumb)$/.exec(path);
    if (prepared) return await service.prepared(await service.agent(), prepared[1], prepared[2]);
    const body = await readJson(request);
    if (path === "/api/agent/pair") return await service.pairAgent(body);
    if (path.startsWith("/api/agent/")) {
      const device = await service.agent();
      if (path === "/api/agent/prepare") return await service.prepare(device);
      if (path === "/api/agent/prepare-complete") return await service.complete(device, body);
      if (path === "/api/agent/poll") return await service.poll(device, body);
      if (path === "/api/agent/heartbeat") return await service.heartbeat(device, body);
      if (path === "/api/agent/ack") return await service.acknowledge(device, body);
      fail(404, "接口不存在");
    }
    const account = await service.account(true);
    if (path === "/api/pair") return await service.pairCode(account);
    if (path === "/api/unpair") return await service.unpair(account, body);
    if (path === "/api/control") return await service.control(account, body);
    if (path === "/api/delete") return await service.manage(account, body, false);
    if (path === "/api/restore") return await service.manage(account, body, true);
    if (path === "/api/logout") return json({ ok: true, signOut: "/signout-with-chatgpt?return_to=%2F" });
    fail(404, "接口不存在");
  } catch (error) {
    if (error instanceof HttpError) return json({ error: error.message }, error.status);
    // Do not log credential headers, private file names, database queries, or tokens.
    return json({ error: "服务处理失败，请稍后重试" }, 500);
  }
}
