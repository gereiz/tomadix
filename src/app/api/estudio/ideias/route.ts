import { rotaEstudio } from "@/modules/estudio/estudio.http";
import { ideiasDaSemana } from "@/modules/estudio/estudio.service";

export const maxDuration = 240;

// O lote é global: só é gerado quando a semana vira, nunca a pedido de um usuário.
export async function GET() {
  return rotaEstudio((ctx) => ideiasDaSemana(ctx));
}
