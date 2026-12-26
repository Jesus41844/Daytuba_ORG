import { describe, expect, it, vi } from "vitest";

const del = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@vercel/blob", () => ({ del, put: vi.fn() }));

import { deleteBlobUrl } from "@/lib/blob";

const HOST = "https://abc.public.blob.vercel-storage.com";

describe("deleteBlobUrl", () => {
  it.each([
    `${HOST}/uploads/tasks/ajena/f.pdf`,
    `${HOST}/uploads/tasks/ajena/f.pdf?x=/uploads/tasks/mia/`,
    `${HOST}/uploads/tasks/mia/../ajena/f.pdf`,
    "https://malo.com/uploads/tasks/mia/f.pdf",
  ])("no borra %s", async (url) => {
    del.mockClear();
    await deleteBlobUrl(url, "uploads/tasks/mia/");
    expect(del).not.toHaveBeenCalled();
  });

  it("borra el archivo propio", async () => {
    del.mockClear();
    await deleteBlobUrl(`${HOST}/uploads/tasks/mia/f.pdf`, "uploads/tasks/mia/");
    expect(del).toHaveBeenCalledOnce();
  });
});
