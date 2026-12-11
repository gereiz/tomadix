import { GoogleGenAI } from "@google/genai";
import { GeminiMultiProvider } from "@/modules/ai/gemini-multi-provider";
import { ImageGenerationProvider } from "./image-provider.interface";
import {
  ImageAspectRatio,
  ImageConnectionTestResult,
  ImageGenerationError,
  ImageGenerationOptions,
  ImageGenerationResult,
  ImageModelDefinition,
  ImageProviderCapabilities,
} from "./image-generation.types";

// Modelo usado se o escolhido estiver indisponível na chave ativa.
const MODELO_RESERVA = "gemini-2.5-flash-image";

const MODELOS: Omit<ImageModelDefinition, "isAvailable" | "isEnabled">[] = [
  { modelId: "gemini-3.1-flash-image", name: "Nano Banana 2", publisher: "Google", description: "Rápido, aceita várias referências e edição.", capabilities: ["TEXT_TO_IMAGE", "IMAGE_TO_IMAGE"], supportedSizes: ["1024x1024", "1280x720", "720x1280"], supportsReferenceImage: true, supportsImageEditing: true, isDefault: true, displayOrder: 0 },
  { modelId: "gemini-3-pro-image", name: "Nano Banana Pro", publisher: "Google", description: "Mais detalhe e texto legível, mais lento.", capabilities: ["TEXT_TO_IMAGE", "IMAGE_TO_IMAGE"], supportedSizes: ["1024x1024", "1280x720", "720x1280"], supportsReferenceImage: true, supportsImageEditing: true, isDefault: false, displayOrder: 1 },
  { modelId: MODELO_RESERVA, name: "Nano Banana", publisher: "Google", description: "Primeira geração, mais barato.", capabilities: ["TEXT_TO_IMAGE", "IMAGE_TO_IMAGE"], supportedSizes: ["1024x1024", "1280x720", "720x1280"], supportsReferenceImage: true, supportsImageEditing: true, isDefault: false, displayOrder: 2 },
];

/**
 * Provedor de imagem do Gemini (família Nano Banana).
 * As chaves vêm do gerenciador multi-chave do Gemini (failover); o apiKey do ImageProviderConfig é ignorado.
 */
export class GeminiImageProvider implements ImageGenerationProvider {
  readonly id = "gemini";
  readonly name = "Google Gemini (Nano Banana)";

  getCapabilities(): ImageProviderCapabilities {
    return {
      supportsReferenceImages: true,
      supportsImageEditing: true,
      supportsNegativePrompt: false,
      supportsMultipleImages: false,
      supportedAspectRatios: ["1:1", "16:9", "9:16", "4:3", "3:4", "21:9"] as ImageAspectRatio[],
      supportedResolutions: ["1024x1024", "1280x720", "720x1280"],
    };
  }

  async listModels(): Promise<ImageModelDefinition[]> {
    return MODELOS.map((m) => ({ ...m, isAvailable: true, isEnabled: true }));
  }

  async testConnection(): Promise<ImageConnectionTestResult> {
    try {
      await GeminiMultiProvider.executeWithFailover(
        { feature: "IMAGE_PROVIDER_TEST", model: MODELO_RESERVA, operationId: `img_test_${Date.now()}`, timeoutMs: 20000 },
        async (apiKey) => {
          await new GoogleGenAI({ apiKey }).models.get({ model: MODELO_RESERVA });
          return { data: true };
        }
      );
      return { success: true, message: "Chaves Gemini ativas e com acesso aos modelos de imagem.", status: "CONNECTED", modelsCount: MODELOS.length };
    } catch (err: any) {
      return { success: false, message: err?.message || "Falha ao acessar o Gemini.", status: "ERROR", rawError: String(err?.message || err) };
    }
  }

  async generateImage(options: ImageGenerationOptions): Promise<ImageGenerationResult> {
    const inicio = Date.now();
    const referencias = options.referenceImages || [];
    const negativo = options.negativePrompt ? `\n\nAvoid: ${options.negativePrompt}` : "";

    const resultado = await GeminiMultiProvider.executeWithFailover<{ b64: string; mimeType: string; texto?: string; modelo: string }>(
      {
        feature: "IMAGE_GENERATION",
        model: options.model,
        operationId: `img_gemini_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
        timeoutMs: 120000,
      },
      async (apiKey, modeloSelecionado) => {
        const ai = new GoogleGenAI({ apiKey });
        const candidatos = Array.from(new Set([modeloSelecionado, MODELO_RESERVA]));
        let ultimoErro: unknown = null;
        for (const modelo of candidatos) {
          try {
            const resposta = await ai.models.generateContent({
              model: modelo,
              contents: [{
                role: "user",
                parts: [
                  ...referencias.map((r) => ({ inlineData: { mimeType: r.mimeType, data: r.data } })),
                  { text: options.prompt + negativo },
                ],
              }],
              config: {
                responseModalities: ["IMAGE", "TEXT"],
                imageConfig: { aspectRatio: options.aspectRatio || "1:1" },
              },
            });
            const partes = resposta.candidates?.[0]?.content?.parts || [];
            const imagem = partes.find((p) => p.inlineData?.data);
            if (!imagem?.inlineData?.data) {
              const motivo = resposta.candidates?.[0]?.finishReason || resposta.promptFeedback?.blockReason;
              throw new ImageGenerationError(
                motivo && motivo !== "STOP"
                  ? `O Gemini recusou gerar esta imagem (${motivo}). Ajuste a descrição ou as referências.`
                  : "O Gemini não devolveu imagem. Tente descrever a cena de outro jeito.",
                "NO_IMAGE_RETURNED",
                422
              );
            }
            return {
              data: {
                b64: imagem.inlineData.data,
                mimeType: imagem.inlineData.mimeType || "image/png",
                texto: partes.find((p) => p.text)?.text,
                modelo,
              },
              tokens: {
                inputTokens: resposta.usageMetadata?.promptTokenCount || 0,
                outputTokens: resposta.usageMetadata?.candidatesTokenCount || 0,
              },
            };
          } catch (err) {
            // Recusa de conteúdo não melhora trocando de modelo.
            if (err instanceof ImageGenerationError) throw err;
            ultimoErro = err;
          }
        }
        throw ultimoErro;
      }
    );

    return {
      imageUrl: "",
      b64Json: resultado.data.b64,
      model: resultado.data.modelo,
      prompt: options.prompt,
      revisedPrompt: resultado.data.texto,
      durationMs: Date.now() - inicio,
      metadata: { mimeType: resultado.data.mimeType },
    };
  }
}
