import fs from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { config } from "../config.js";

// Photo storage behind one interface. "s3" works with AWS S3, MinIO,
// Cloudflare R2, etc. and keeps API instances stateless; "local" writes to
// disk and is meant for single-node development only.

export interface Storage {
  put(key: string, body: Buffer, contentType: string): Promise<void>;
  remove(key: string): Promise<void>;
  publicUrl(key: string): string;
}

class LocalStorage implements Storage {
  constructor(private readonly dir: string) {}
  async put(key: string, body: Buffer): Promise<void> {
    const file = path.join(this.dir, key);
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, body);
  }
  async remove(key: string): Promise<void> {
    await fs.rm(path.join(this.dir, key), { force: true });
  }
  publicUrl(key: string): string {
    return `/uploads/${key}`;
  }
}

class S3Storage implements Storage {
  private readonly client = new S3Client({
    region: config.S3_REGION,
    endpoint: config.S3_ENDPOINT,
    forcePathStyle: config.S3_FORCE_PATH_STYLE,
    credentials:
      config.S3_ACCESS_KEY_ID && config.S3_SECRET_ACCESS_KEY
        ? { accessKeyId: config.S3_ACCESS_KEY_ID, secretAccessKey: config.S3_SECRET_ACCESS_KEY }
        : undefined,
  });
  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: config.S3_BUCKET,
        Key: key,
        Body: body,
        ContentType: contentType,
        CacheControl: "public, max-age=31536000, immutable",
      }),
    );
  }
  async remove(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: config.S3_BUCKET, Key: key }));
  }
  publicUrl(key: string): string {
    return `${config.S3_PUBLIC_URL!.replace(/\/$/, "")}/${key}`;
  }
}

export const localUploadDir = path.resolve(process.cwd(), config.LOCAL_UPLOAD_DIR);

export const storage: Storage = config.STORAGE_DRIVER === "s3" ? new S3Storage() : new LocalStorage(localUploadDir);

/** Detect the image type from magic bytes rather than trusting the client's Content-Type. */
export function sniffImageType(buf: Buffer): { mime: string; ext: string } | null {
  if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return { mime: "image/jpeg", ext: "jpg" };
  if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    return { mime: "image/png", ext: "png" };
  if (buf.length >= 12 && buf.toString("ascii", 0, 4) === "RIFF" && buf.toString("ascii", 8, 12) === "WEBP")
    return { mime: "image/webp", ext: "webp" };
  return null;
}
