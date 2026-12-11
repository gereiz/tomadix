import { z } from "zod";
import { rotaEstudio, lerCorpo } from "@/modules/estudio/estudio.http";
import { EstudioError } from "@/modules/estudio/estudio.service";
import { aplicarFiltroEstetica, temFiltro } from "@/modules/estudio/estudio.filtros";

const filtroSchema = z.object({
  /** Id da estética do catálogo. */
  filtro: z.string().refine(temFiltro, "Essa estética não tem filtro."),
  imagem: z.string().max(20_000_000).regex(/^data:image\/(png|jpe?g|webp);base64,/, "Envie uma imagem PNG, JPG ou WebP."),
});

/** Aplica um filtro de imagem com código (sem IA, sem créditos). Devolve JPEG em data URL. */
export async function POST(req: Request) {
  return rotaEstudio(async () => {
    const { filtro, imagem } = await lerCorpo(req, filtroSchema);
    const entrada = Buffer.from(imagem.slice(imagem.indexOf(",") + 1), "base64");
    const saida = await aplicarFiltroEstetica(entrada, filtro).catch(() => {
      throw new EstudioError("Não foi possível ler essa imagem.");
    });
    return { imagem: `data:image/jpeg;base64,${saida.toString("base64")}` };
  });
}
