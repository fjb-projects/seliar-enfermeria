import { describe, expect, it, vi } from "vitest";
import { createPhotoStorage, readNewsPhoto, serveNewsPhoto } from "./news-photo.server";

const ID = "00000000-0000-4000-8000-000000000001";
const webp = () => new Uint8Array([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80, 1]);
const jpeg = () => new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1]);
const env = {
  R2_ACCOUNT_ID: "a".repeat(32),
  R2_ACCESS_KEY_ID: "key-id",
  R2_ACCESS_KEY_SECRET: "key-secret",
  R2_BUCKET: "photos",
};
const file = (bytes: Uint8Array<ArrayBuffer>, type: string) => new File([bytes], "photo", { type });

describe("uploaded photos", () => {
  it("accepts WebP and JPEG by their content", async () => {
    expect((await readNewsPhoto(file(webp(), "image/webp"))).type).toBe("image/webp");
    expect((await readNewsPhoto(file(jpeg(), "image/png"))).type).toBe("image/jpeg");
  });

  it("rejects anything else and oversized files", async () => {
    const svg = new TextEncoder().encode("<svg onload=alert(1)>");
    await expect(readNewsPhoto(file(svg, "image/jpeg"))).rejects.toThrow("JPG o WebP");
    const big = new Uint8Array(2 * 1024 * 1024 + 1);
    big.set(jpeg());
    await expect(readNewsPhoto(file(big, "image/jpeg"))).rejects.toThrow("pesada");
    await expect(readNewsPhoto("text")).rejects.toThrow("foto");
  });
});

describe("photo storage", () => {
  it("is unavailable until the four variables are set", () => {
    expect(createPhotoStorage({ ...env, R2_BUCKET: " " })).toBeNull();
  });

  it("signs uploads and reads of the news folder in the bucket", async () => {
    const calls: [string, RequestInit][] = [];
    const storage = createPhotoStorage(env, async (url, init) => {
      calls.push([String(url), init!]);
      return new Response(null, { status: 200 });
    })!;
    await storage.put(ID, { bytes: webp(), type: "image/webp" });
    await storage.get(ID);
    const target = `https://${"a".repeat(32)}.r2.cloudflarestorage.com/photos/news/${ID}`;
    expect(calls.map(([url, init]) => `${init.method} ${url}`)).toEqual([
      `PUT ${target}`,
      `GET ${target}`,
    ]);
    const headers = new Headers(calls[0]![1].headers);
    expect(headers.get("content-type")).toBe("image/webp");
    expect(headers.get("authorization")).toMatch(
      /^AWS4-HMAC-SHA256 Credential=key-id\/\d{8}\/auto\/s3\/aws4_request, SignedHeaders=host;x-amz-content-sha256;x-amz-date, Signature=[0-9a-f]{64}$/,
    );
    expect(JSON.stringify(calls)).not.toContain("key-secret");
  });

  it("fails an upload the bucket refuses", async () => {
    const storage = createPhotoStorage(env, async () => new Response(null, { status: 403 }))!;
    await expect(storage.put(ID, { bytes: jpeg(), type: "image/jpeg" })).rejects.toThrow(
      "No se pudo subir la foto.",
    );
  });
});

describe("photo storage failures", () => {
  const offline = async (): Promise<Response> => {
    throw new TypeError("fetch failed");
  };

  it("explains a bucket that cannot be reached", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const storage = createPhotoStorage(env, offline)!;
    await expect(storage.put(ID, { bytes: jpeg(), type: "image/jpeg" })).rejects.toThrow(
      "No se pudo subir la foto.",
    );
    const response = await serveNewsPhoto(ID, {
      visibility: async () => "public",
      isAdministrator: async () => false,
      storage,
    });
    expect(response.status).toBe(404);
  });

  it("treats a malformed endpoint as not configured", () => {
    expect(createPhotoStorage({ ...env, S3_API_URL: "no-scheme.example" })).toBeNull();
  });
});

describe("serving a photo", () => {
  const stored = () =>
    new Response(jpeg(), { status: 200, headers: { "content-type": "image/jpeg" } });
  const serve = (
    visibility: "public" | "private" | null,
    admin = false,
    get = vi.fn(async () => stored()),
  ) =>
    serveNewsPhoto(ID, {
      visibility: async () => visibility,
      isAdministrator: async () => admin,
      storage: { put: vi.fn(), get },
    });

  it("gives a published photo to anyone, cacheable for an hour", async () => {
    const response = await serve("public");
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("image/jpeg");
    expect(response.headers.get("cache-control")).toBe("public, max-age=600, s-maxage=3600");
    expect(response.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("keeps an unpublished photo for administrators, never cached", async () => {
    const get = vi.fn(async () => stored());
    expect((await serve("private", false, get)).status).toBe(404);
    expect(get).not.toHaveBeenCalled();
    const response = await serve("private", true);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
  });

  it("answers not found for a photo no story uses or the bucket lacks", async () => {
    const get = vi.fn(async () => stored());
    expect((await serve(null, true, get)).status).toBe(404);
    expect(get).not.toHaveBeenCalled();
    const missing = vi.fn(async () => new Response(null, { status: 404 }));
    expect((await serve("public", false, missing)).status).toBe(404);
  });

  it("never serves a stored file that is not a photo", async () => {
    const html = vi.fn(
      async () => new Response("<p>", { headers: { "content-type": "text/html" } }),
    );
    expect((await serve("public", false, html)).status).toBe(404);
  });
});
