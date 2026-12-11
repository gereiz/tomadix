import { rotaEstudio, lerCorpo } from "@/modules/estudio/estudio.http";
import { gerarImagemSchema } from "@/modules/estudio/estudio.schema";
import { gerarImagem } from "@/modules/estudio/estudio.service";

export const maxDuration = 180;

export async function POST(req: Request) {
  return rotaEstudio(async (ctx) => gerarImagem(await lerCorpo(req, gerarImagemSchema), ctx), { usaIA: true });
}
