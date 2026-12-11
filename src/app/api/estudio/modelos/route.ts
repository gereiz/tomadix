import { rotaEstudio } from "@/modules/estudio/estudio.http";
import { MODELOS_IMAGEM } from "@/modules/estudio/estudio.catalog";
import { MODELO_PADRAO } from "@/modules/estudio/estudio.service";
import { ImageEntitlementService } from "@/modules/image-generation/image-entitlement.service";
import { PlatformSettingsService } from "@/modules/admin/platform-settings.service";

export const dynamic = "force-dynamic";

/** Modelos para o seletor do Estúdio: os Pollinations liberados para o plano + os Nano Banana (Gemini). */
export async function GET() {
  return rotaEstudio(async (ctx) => {
    // Geração de imagem desligada no admin: a tela mostra só o prompt.
    if (!(await PlatformSettingsService.isImageGenerationEnabled())) return { imagemAtiva: false, padrao: "", modelos: [] };
    const r = await ImageEntitlementService.getAvailableModelsForWorkspace(ctx.workspaceId);
    const pollinations = (r.models || [])
      .filter((m) => !m.id.startsWith("gemini-"))
      .map((m) => ({ id: m.id, nome: m.name, maxRefs: m.supportsReferenceImage ? 1 : 0, creditos: m.creditCost }));
    const gemini = MODELOS_IMAGEM.map((m) => ({ id: m.id, nome: `${m.nome} (Gemini)`, maxRefs: 5, creditos: null as number | null }));
    const padrao = pollinations.some((m) => m.id === MODELO_PADRAO) ? MODELO_PADRAO : pollinations.find((m) => m.maxRefs)?.id || pollinations[0]?.id || gemini[0].id;
    return { imagemAtiva: true, padrao, modelos: [...pollinations, ...gemini] };
  });
}
