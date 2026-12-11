import { rotaEstudio, lerCorpo } from "@/modules/estudio/estudio.http";
import { imagemEntrada, importarEsteticaSchema } from "@/modules/estudio/estudio.schema";
import { apagarEstetica, criarEstetica, listarEsteticas } from "@/modules/estudio/estudio.service";

const criarSchema = importarEsteticaSchema.extend({ capa: imagemEntrada.optional() });

export async function GET() {
  return rotaEstudio((ctx) => listarEsteticas(ctx));
}

export async function POST(req: Request) {
  return rotaEstudio(async (ctx) => criarEstetica(await lerCorpo(req, criarSchema), ctx));
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id") || "";
  return rotaEstudio((ctx) => apagarEstetica(id, ctx));
}
