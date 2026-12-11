import { rotaEstudio } from "@/modules/estudio/estudio.http";
import { apagarImagem, listarGaleria } from "@/modules/estudio/estudio.service";

export async function GET(req: Request) {
  const cursor = new URL(req.url).searchParams.get("cursor") || undefined;
  return rotaEstudio((ctx) => listarGaleria(ctx, cursor));
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id") || "";
  return rotaEstudio((ctx) => apagarImagem(id, ctx));
}
