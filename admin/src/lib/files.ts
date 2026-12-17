import "server-only";
import { randomUUID } from "node:crypto";
import sharp from "sharp";

const MAX_BYTES = 4 * 1024 * 1024;

export interface SafeFile {
  data: Buffer;
  type: string;
  name: string;
}

/**
 * Checks an upload by its content, not by its name. Pictures are redrawn, which proves they are
 * pictures and removes hidden data such as locations. Returns null when the file is not acceptable.
 */
export async function readUpload(file: unknown, { pdf = false, width = 1600 } = {}): Promise<SafeFile | null> {
  if (!(file instanceof File) || file.size === 0 || file.size > MAX_BYTES) return null;
  const source = Buffer.from(await file.arrayBuffer());
  if (pdf && source.subarray(0, 5).toString("latin1") === "%PDF-") {
    return { data: source, type: "application/pdf", name: `${randomUUID()}.pdf` };
  }
  try {
    const image = sharp(source, { limitInputPixels: 50_000_000 });
    const { format } = await image.metadata();
    if (!["jpeg", "png", "webp"].includes(format ?? "")) return null;
    const data = await image.rotate().resize({ width, withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
    return { data, type: "image/webp", name: `${randomUUID()}.webp` };
  } catch {
    return null;
  }
}
