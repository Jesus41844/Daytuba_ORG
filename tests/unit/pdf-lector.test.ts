import { beforeEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/blob-upload/route";
import { confirmTaskPdfUpload, deleteTaskPdf } from "@/features/files/actions";

const state = vi.hoisted(() => ({ memberRole: "viewer", writes: 0 }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/auth/session", () => ({
  requireSession: async () => ({ uid: "yo" }),
}));
vi.mock("@/lib/blob", () => ({
  PDF_MAX_SIZE_BYTES: 1,
  deleteBlobUrl: vi.fn(),
  isBlobUnder: () => true,
}));
vi.mock("@vercel/blob", () => ({
  issueSignedToken: vi.fn(async () => "token"),
  presignUrl: vi.fn(async () => ({ presignedUrl: "https://blob.example.test" })),
}));
vi.mock("@/db", () => ({
  db: {
    // La consulta del rol pide `memberRole`; la otra es la tarea, creada por "yo".
    select: (fields: object) => {
      const rows =
        "memberRole" in fields
          ? [{ ownerId: "otra", memberRole: state.memberRole, workspaceRole: null }]
          : [{ userId: "yo", projectId: "p1", pdfUrl: "https://blob.example.test/a.pdf" }];
      const query: object = Object.assign(Promise.resolve(rows), {
        from: () => query,
        leftJoin: () => query,
        where: () => query,
        limit: () => query,
      });
      return query;
    },
    update: () => ({
      set: () => ({ where: async () => void state.writes++ }),
    }),
  },
}));

const upload = () =>
  POST(
    new Request("http://localhost/api/blob-upload", {
      method: "POST",
      body: JSON.stringify({
        type: "blob.generate-presigned-url",
        payload: {
          pathname: "uploads/tasks/t1/a.pdf",
          clientPayload: JSON.stringify({ kind: "task", id: "t1" }),
        },
      }),
    })
  );

describe("PDF de una tarea propia en un proyecto ajeno", () => {
  beforeEach(() => {
    state.writes = 0;
  });

  it("si pasó a lector, no puede subirlo, cambiarlo ni borrarlo", async () => {
    state.memberRole = "viewer";
    const denied = {
      success: false,
      error: "No tienes permisos de edición en esta tarea",
    };
    expect((await upload()).status).toBe(400);
    expect(await confirmTaskPdfUpload("t1", "https://blob.example.test/b.pdf", "b.pdf")).toEqual(denied);
    expect(await deleteTaskPdf("t1")).toEqual(denied);
    expect(state.writes).toBe(0);
  });

  it("si es miembro, sigue pudiendo", async () => {
    state.memberRole = "member";
    expect((await upload()).status).toBe(200);
    expect((await confirmTaskPdfUpload("t1", "https://blob.example.test/b.pdf", "b.pdf")).success).toBe(true);
    expect((await deleteTaskPdf("t1")).success).toBe(true);
    expect(state.writes).toBe(2);
  });
});
