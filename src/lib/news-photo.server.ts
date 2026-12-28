import { createHash, createHmac } from "node:crypto";
import { z } from "zod";
import { NEWS_PHOTO_MAX_BYTES } from "./news";

export type PhotoType = "image/webp" | "image/jpeg";
export type Photo = { bytes: Uint8Array<ArrayBuffer>; type: PhotoType };
export type PhotoStorage = {
  put(id: string, photo: Photo): Promise<void>;
  get(id: string): Promise<Response>;
};

/** Decided by the first bytes: the name and the declared type of an upload prove nothing. */
function photoType(bytes: Uint8Array): PhotoType | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP") return "image/webp";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  return null;
}

export async function readNewsPhoto(value: unknown): Promise<Photo> {
  if (!(value instanceof Blob)) throw new Error("Elige una foto.");
  if (value.size > NEWS_PHOTO_MAX_BYTES) throw new Error("La foto es demasiado pesada.");
  const bytes = new Uint8Array(await value.arrayBuffer());
  const type = photoType(bytes);
  if (!type) throw new Error("La foto debe ser JPG o WebP.");
  return { bytes, type };
}

const sha256 = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");
const hmac = (key: string | Buffer, value: string) =>
  createHmac("sha256", key).update(value).digest();

/** Cloudflare R2 through its S3 API. The bucket stays private: only the app holds the keys. */
export function createPhotoStorage(
  env: Record<string, string | undefined>,
  request: typeof fetch = fetch,
): PhotoStorage | null {
  const account = env["R2_ACCOUNT_ID"]?.trim();
  const keyId = env["R2_ACCESS_KEY_ID"]?.trim();
  const secret = env["R2_ACCESS_KEY_SECRET"]?.trim();
  const bucket = env["R2_BUCKET"]?.trim();
  if (!account || !keyId || !secret || !bucket) return null;
  const address = env["S3_API_URL"]?.trim() || `https://${account}.r2.cloudflarestorage.com`;
  if (!URL.canParse(address)) return null;
  const endpoint = new URL(address);

  /** AWS signature version 4, which R2 expects. */
  function send(method: "GET" | "PUT", id: string, photo?: Photo) {
    const path = `/${encodeURIComponent(bucket!)}/news/${encodeURIComponent(id)}`;
    const date = new Date().toISOString().replace(/[-:]|\.\d{3}/g, "");
    const scope = `${date.slice(0, 8)}/auto/s3/aws4_request`;
    const hash = sha256(photo?.bytes ?? "");
    const signed = "host;x-amz-content-sha256;x-amz-date";
    const canonical = [
      method,
      path,
      "",
      `host:${endpoint.host}\nx-amz-content-sha256:${hash}\nx-amz-date:${date}\n`,
      signed,
      hash,
    ].join("\n");
    const key = [date.slice(0, 8), "auto", "s3", "aws4_request"].reduce<string | Buffer>(
      hmac,
      `AWS4${secret}`,
    );
    const signature = hmac(
      key,
      ["AWS4-HMAC-SHA256", date, scope, sha256(canonical)].join("\n"),
    ).toString("hex");
    return request(endpoint.origin + path, {
      method,
      headers: {
        "x-amz-content-sha256": hash,
        "x-amz-date": date,
        authorization: `AWS4-HMAC-SHA256 Credential=${keyId}/${scope}, SignedHeaders=${signed}, Signature=${signature}`,
        ...(photo ? { "content-type": photo.type } : {}),
      },
      ...(photo ? { body: photo.bytes } : {}),
      signal: AbortSignal.timeout(20_000),
    });
  }

  return {
    async put(id, photo) {
      const response = await send("PUT", id, photo).catch(() => null);
      if (!response?.ok) {
        console.error("Photo upload failed with status", response?.status ?? "no answer");
        throw new Error("No se pudo subir la foto. Vuelve a intentarlo.");
      }
    },
    get: (id) => send("GET", id),
  };
}

const notFound = () => new Response(null, { status: 404 });

export async function serveNewsPhoto(
  id: string,
  {
    visibility,
    isAdministrator,
    storage,
  }: {
    visibility: (id: string) => Promise<"public" | "private" | null>;
    isAdministrator: () => Promise<boolean>;
    storage: PhotoStorage | null;
  },
): Promise<Response> {
  if (!storage || !z.string().uuid().safeParse(id).success) return notFound();
  const access = await visibility(id);
  if (!access || (access === "private" && !(await isAdministrator()))) return notFound();
  const stored = await storage.get(id).catch(() => null);
  const type = stored?.headers.get("content-type");
  if (!stored?.ok || (type !== "image/webp" && type !== "image/jpeg")) return notFound();
  return new Response(stored.body, {
    headers: {
      "content-type": type,
      // Short enough that archiving a story takes its photo down in about an hour.
      "cache-control":
        access === "public" ? "public, max-age=600, s-maxage=3600" : "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
