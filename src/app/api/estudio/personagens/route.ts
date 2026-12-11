import { rotaEstudio, lerCorpo } from "@/modules/estudio/estudio.http";
import { criarPersonagemSchema } from "@/modules/estudio/estudio.schema";
import { apagarPersonagem, criarPersonagem, listarPersonagens } from "@/modules/estudio/estudio.service";

export async function GET() {
  return rotaEstudio((ctx) => listarPersonagens(ctx));
}

export async function POST(req: Request) {
  return rotaEstudio(async (ctx) => criarPersonagem(await lerCorpo(req, criarPersonagemSchema), ctx));
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id") || "";
  return rotaEstudio((ctx) => apagarPersonagem(id, ctx));
}
