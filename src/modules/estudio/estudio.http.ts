import { NextResponse } from "next/server";
import { ZodError, type z } from "zod";
import { getCurrentWorkspace, AuthenticationError, AuthorizationError } from "@/lib/auth";
import { aiRateLimitResponse } from "@/lib/ai-rate-limit";
import { ImageGenerationError } from "@/modules/image-generation/image-generation.types";
import { GeminiError } from "@/modules/ai/gemini-provider";
import { EstudioError } from "./estudio.service";

export type CtxEstudio = { workspaceId: string; userId: string };

/** Envolve uma rota do Estúdio: autentica, opcionalmente limita uso de IA e traduz erros em JSON. */
export async function rotaEstudio(
  fn: (ctx: CtxEstudio) => Promise<unknown>,
  opcoes: { usaIA?: boolean } = {}
): Promise<NextResponse> {
  try {
    const { user, workspace } = await getCurrentWorkspace();
    if (opcoes.usaIA) {
      const limitado = aiRateLimitResponse(workspace.id);
      if (limitado) return limitado;
    }
    const dados = await fn({ workspaceId: workspace.id, userId: user.id });
    return NextResponse.json(dados ?? { ok: true });
  } catch (e) {
    if (e instanceof ZodError) return NextResponse.json({ error: e.issues[0]?.message || "Dados inválidos." }, { status: 400 });
    if (e instanceof EstudioError) return NextResponse.json({ error: e.message }, { status: e.statusCode });
    if (e instanceof ImageGenerationError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.statusCode });
    if (e instanceof GeminiError) return NextResponse.json({ error: e.message, code: e.code }, { status: e.statusCode });
    if (e instanceof AuthorizationError) return NextResponse.json({ error: e.message }, { status: 403 });
    if (e instanceof AuthenticationError) return NextResponse.json({ error: e.message }, { status: 401 });
    console.error("[Estudio] Erro inesperado:", e);
    return NextResponse.json({ error: "Algo deu errado no Estúdio. Tente de novo." }, { status: 500 });
  }
}

export async function lerCorpo<S extends z.ZodTypeAny>(req: Request, schema: S): Promise<z.output<S>> {
  const bruto = await req.json().catch(() => {
    throw new EstudioError("Corpo da requisição inválido.");
  });
  return schema.parse(bruto);
}
