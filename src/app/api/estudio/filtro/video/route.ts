import { NextResponse } from "next/server";
import { getCurrentWorkspace, AuthenticationError, AuthorizationError } from "@/lib/auth";
import { temFiltro } from "@/modules/estudio/estudio.filtros";
import { aplicarFiltroVideo, VIDEO_MAX_BYTES } from "@/modules/estudio/estudio.video";

export const maxDuration = 300;

const TIPOS = ["video/mp4", "video/quicktime", "video/webm"];

/** Filtro da estética em vídeo (ffmpeg, sem IA nem créditos). Recebe multipart (arquivo + filtro) e devolve o MP4. */
export async function POST(req: Request) {
  try {
    await getCurrentWorkspace();
    const form = await req.formData().catch(() => null);
    const arquivo = form?.get("arquivo");
    const filtro = String(form?.get("filtro") || "");
    if (!(arquivo instanceof File)) return erro("Envie um vídeo.", 400);
    if (!TIPOS.includes(arquivo.type)) return erro("Use MP4, MOV ou WebM.", 400);
    if (arquivo.size > VIDEO_MAX_BYTES) return erro("O vídeo passa de 100 MB.", 413);
    if (!temFiltro(filtro)) return erro("Essa estética não tem filtro.", 400);

    const saida = await aplicarFiltroVideo(Buffer.from(await arquivo.arrayBuffer()), filtro);
    return new NextResponse(new Uint8Array(saida), {
      headers: { "Content-Type": "video/mp4", "Content-Disposition": `attachment; filename="filtro-${filtro}.mp4"` },
    });
  } catch (e) {
    if (e instanceof AuthorizationError) return erro(e.message, 403);
    if (e instanceof AuthenticationError) return erro(e.message, 401);
    console.error("[Estudio] Filtro de vídeo:", e);
    return erro((e as Error).message || "Não foi possível processar esse vídeo.", 500);
  }
}

function erro(mensagem: string, status: number) {
  return NextResponse.json({ error: mensagem }, { status });
}
