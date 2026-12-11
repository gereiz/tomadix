import { rotaEstudio, lerCorpo } from "@/modules/estudio/estudio.http";
import { gerarImagemSchema } from "@/modules/estudio/estudio.schema";
import { gerarPrompt } from "@/modules/estudio/estudio.service";

export const maxDuration = 120;

/** Prompt escrito pelo Gemini, sem gerar imagem. */
export async function POST(req: Request) {
  return rotaEstudio(async (ctx) => gerarPrompt(await lerCorpo(req, gerarImagemSchema), ctx), { usaIA: true });
}
