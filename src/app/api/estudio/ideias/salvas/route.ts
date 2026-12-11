import { rotaEstudio, lerCorpo } from "@/modules/estudio/estudio.http";
import { salvarIdeiaSchema } from "@/modules/estudio/estudio.schema";
import { apagarIdeiaSalva, listarIdeiasSalvas, salvarIdeia } from "@/modules/estudio/estudio.service";

export async function GET() {
  return rotaEstudio((ctx) => listarIdeiasSalvas(ctx));
}

export async function POST(req: Request) {
  return rotaEstudio(async (ctx) => salvarIdeia((await lerCorpo(req, salvarIdeiaSchema)).ideia, ctx));
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id") || "";
  return rotaEstudio((ctx) => apagarIdeiaSalva(id, ctx));
}
