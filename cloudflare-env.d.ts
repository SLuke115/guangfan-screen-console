declare namespace Cloudflare {
  interface Env {
    DB?: D1Database;
    BUCKET?: R2Bucket;
    RELEASE_UPLOAD_TOKEN?: string;
  }
}
