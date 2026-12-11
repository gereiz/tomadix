import { rotaEstudio, lerCorpo } from "@/modules/estudio/estudio.http";
import { inspiracaoSchema } from "@/modules/estudio/estudio.schema";
import { feedInspiracoes, publicarInspiracao } from "@/modules/estudio/estudio.service";

export async function GET(req: Request) {
  const cursor = new URL(req.url).searchParams.get("cursor") || undefined;
  return rotaEstudio(() => feedInspiracoes(cursor));
}

export async function POST(req: Request) {
  return rotaEstudio(async (ctx) => {
    const { imageId, publicar } = await lerCorpo(req, inspiracaoSchema);
    await publicarInspiracao(imageId, publicar, ctx);
  });
}
