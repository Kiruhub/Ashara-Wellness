import { randomUUID } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { HttpError } from "./rbac";

const MAX_PROOF_BYTES = 5 * 1024 * 1024; // 5 MB

type DetectedImage = { contentType: string; extension: string };

/** Magic-byte sniffing so a renamed non-image cannot be stored as a screenshot. */
function detectImage(bytes: Buffer): DetectedImage | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
    return { contentType: "image/png", extension: ".png" };
  }
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return { contentType: "image/jpeg", extension: ".jpg" };
  }
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString("ascii") === "RIFF" &&
    bytes.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return { contentType: "image/webp", extension: ".webp" };
  }
  if (
    bytes.length >= 6 &&
    (bytes.subarray(0, 6).toString("ascii") === "GIF87a" ||
      bytes.subarray(0, 6).toString("ascii") === "GIF89a")
  ) {
    return { contentType: "image/gif", extension: ".gif" };
  }
  return null;
}

export async function validateTransferProof(
  file: File,
): Promise<{ buffer: Buffer; contentType: string; extension: string }> {
  if (file.size > MAX_PROOF_BYTES) {
    throw new HttpError(400, "Transfer screenshot must be 5 MB or smaller", "PROOF_TOO_LARGE");
  }
  const buffer = Buffer.from(await file.arrayBuffer());
  if (buffer.length === 0 || buffer.length > MAX_PROOF_BYTES) {
    throw new HttpError(400, "Transfer screenshot is empty or exceeds 5 MB", "PROOF_INVALID");
  }
  const detected = detectImage(buffer);
  if (!detected) {
    throw new HttpError(
      400,
      "Transfer proof must be a PNG, JPEG, WebP or GIF image",
      "PROOF_INVALID",
    );
  }
  return { buffer, contentType: detected.contentType, extension: detected.extension };
}

export function makeTransferProofKey(branchCode: string, extension: string): string {
  const safeCode = branchCode.toLowerCase().replace(/[^a-z0-9_-]/g, "");
  const month = new Date().toISOString().slice(0, 7);
  return `transfer-proofs/${safeCode}/${month}/${randomUUID()}${extension}`;
}

function assertSafeKey(key: string): void {
  if (!key || key.includes("..") || key.startsWith("/") || key.includes("\\") || /[\0]/.test(key)) {
    throw new HttpError(400, "Invalid storage key", "INVALID_KEY");
  }
}

export interface StorageAdapter {
  put(key: string, buffer: Buffer, contentType: string): Promise<void>;
  get(key: string): Promise<{ body: Buffer; contentType: string }>;
}

class LocalStorageAdapter implements StorageAdapter {
  // turbopackIgnore keeps dynamic filesystem access from tracing the entire project (including /public)
  private root = path.resolve(/* turbopackIgnore: true */ process.cwd(), process.env.LOCAL_UPLOAD_DIR || ".uploads");

  private resolveKey(key: string): string {
    assertSafeKey(key);
    const target = path.resolve(this.root, key);
    if (!target.startsWith(this.root + path.sep)) {
      throw new HttpError(400, "Invalid storage key", "INVALID_KEY");
    }
    return target;
  }

  async put(key: string, buffer: Buffer, contentType: string): Promise<void> {
    const target = this.resolveKey(key);
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, buffer);
    await writeFile(`${target}.content-type`, contentType, "utf8");
  }

  async get(key: string): Promise<{ body: Buffer; contentType: string }> {
    const target = this.resolveKey(key);
    const body = await readFile(target);
    let contentType = "application/octet-stream";
    try {
      contentType = (await readFile(`${target}.content-type`, "utf8")).trim();
    } catch {
      // Sidecar is optional; derive from magic bytes if missing.
      contentType = detectImage(body)?.contentType ?? "application/octet-stream";
    }
    return { body, contentType };
  }
}

class R2StorageAdapter implements StorageAdapter {
  private client: S3Client;
  private bucket: string;

  constructor() {
    this.bucket = process.env.R2_BUCKET_NAME!;
    this.client = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID!,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY!,
      },
    });
  }

  async put(key: string, buffer: Buffer, contentType: string): Promise<void> {
    assertSafeKey(key);
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: buffer,
        ContentType: contentType,
        CacheControl: "private, no-store",
      }),
    );
  }

  async get(key: string): Promise<{ body: Buffer; contentType: string }> {
    assertSafeKey(key);
    const response = await this.client.send(
      new GetObjectCommand({ Bucket: this.bucket, Key: key }),
    );
    if (!response.Body) throw new HttpError(404, "Screenshot not found");
    const body = Buffer.from(await response.Body.transformToByteArray());
    return { body, contentType: response.ContentType ?? detectImage(body)?.contentType ?? "application/octet-stream" };
  }
}

/** Cloudflare R2 when configured; otherwise local filesystem fallback (.uploads/). */
export function getStorage(): StorageAdapter {
  if (
    process.env.R2_ACCOUNT_ID &&
    process.env.R2_ACCESS_KEY_ID &&
    process.env.R2_SECRET_ACCESS_KEY &&
    process.env.R2_BUCKET_NAME
  ) {
    return new R2StorageAdapter();
  }
  return new LocalStorageAdapter();
}
