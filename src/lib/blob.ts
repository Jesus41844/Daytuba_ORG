import { del, put } from "@vercel/blob";

export const PDF_MAX_SIZE_BYTES = 10 * 1024 * 1024;
export const IMAGE_MAX_SIZE_BYTES = 4 * 1024 * 1024;

const BLOB_URL_RE = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i;

/** El archivo está en nuestro tipo de store y dentro de la carpeta dada. */
export function isBlobUnder(
  url: string | null | undefined,
  prefix: string
): url is string {
  return (
    typeof url === "string" &&
    BLOB_URL_RE.test(url) &&
    new URL(url).pathname.startsWith(`/${prefix}`)
  );
}

/** `prefix` es la carpeta del dueño: nunca borra un archivo ajeno. */
export async function deleteBlobUrl(
  url: string | null | undefined,
  prefix: string
): Promise<void> {
  if (!isBlobUnder(url, prefix)) return;
  await del(url).catch(() => {});
}

export async function putPublic(
  key: string,
  body: Buffer,
  contentType: string
): Promise<string> {
  const result = await put(key, body, {
    access: "public",
    contentType,
    addRandomSuffix: false,
  });
  return result.url;
}