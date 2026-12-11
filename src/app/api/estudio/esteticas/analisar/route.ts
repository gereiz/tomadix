import { rotaEstudio, lerCorpo } from "@/modules/estudio/estudio.http";
import { analisarEsteticaSchema } from "@/modules/estudio/estudio.schema";
import { analisarEstetica } from "@/modules/estudio/estudio.service";

export const maxDuration = 120;

export async function POST(req: Request) {
  return rotaEstudio(async (ctx) => analisarEstetica((await lerCorpo(req, analisarEsteticaSchema)).imagens, ctx), { usaIA: true });
}
