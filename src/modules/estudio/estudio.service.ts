import { readFile } from "node:fs/promises";
import path from "node:path";
import { GoogleGenAI, type Part } from "@google/genai";
import { z } from "zod";
import { db } from "@/lib/db";
import { GeminiMultiProvider } from "@/modules/ai/gemini-multi-provider";
import { ImageGenerationService } from "@/modules/image-generation/image-generation.service";
import { ImageStorageService } from "@/modules/image-generation/image-storage.service";
import { montarPromptEstudio, type DadosEstetica } from "./estudio.prompt";
import { imagePromptOutputSchema } from "@/modules/prompt-engine/prompt-engine.schema";
import { dadosEsteticaSchema, type GerarImagemEntrada } from "./estudio.schema";
import { ESTETICAS, capaCatalogo } from "./estudio.catalog";
import { aplicarFiltroEstetica, temFiltro } from "./estudio.filtros";

export class EstudioError extends Error {
  constructor(message: string, public statusCode = 400) {
    super(message);
    this.name = "EstudioError";
  }
}

type Ctx = { workspaceId: string; userId: string };
type ImagemInline = { mimeType: string; data: string };

/** Pollinations por padrão: as chaves Gemini atuais não têm quota de imagem. */
export const MODELO_PADRAO = "black-forest-labs/flux.1-kontext-pro";

const MODELO_TEXTO = () => process.env.GEMINI_DEFAULT_MODEL || "gemini-3.5-flash";

/** Converte data URL ou imagem já salva (/generated-images/...) em base64 para o Gemini. */
/** Imagem de exemplo da estética (miniatura do catálogo ou capa da estética pessoal), em base64. */
async function imagemEstilo(url: string | null): Promise<ImagemInline | null> {
  if (!url) return null;
  try {
    if (/^\/estudio\/thumbs\/[\w-]+\.webp$/.test(url))
      return { mimeType: "image/webp", data: (await readFile(path.join(process.cwd(), "public", url))).toString("base64") };
    return await paraInline(url);
  } catch {
    return null; // sem a imagem, a estética segue só pelo texto
  }
}

const AVISO_ESTILO =
  "The LAST attached image is a STYLE REFERENCE only: match its look exactly (color cast, contrast, fading, grain, lens, lighting quality, medium) but never copy its people, objects, place or composition.";

async function paraInline(img: string): Promise<ImagemInline> {
  const m = img.match(/^data:(image\/[\w+.-]+);base64,(.+)$/);
  if (m) return { mimeType: m[1], data: m[2] };
  const buf = await ImageStorageService.readImage(img);
  if (!buf) throw new EstudioError("Uma das imagens anexadas não foi encontrada. Envie de novo.", 404);
  return { mimeType: "image/webp", data: buf.toString("base64") };
}

/** Salva fotos enviadas pelo usuário e devolve as URLs públicas. Imagens já salvas passam direto. */
async function salvarFotos(fotos: string[], ctx: Ctx): Promise<string[]> {
  return Promise.all(
    fotos.map(async (f) => {
      if (f.startsWith("/generated-images/")) return f;
      const { publicUrl } = await ImageStorageService.persistImage({ b64Json: f, userId: ctx.userId, workspaceId: ctx.workspaceId });
      if (!publicUrl.startsWith("/generated-images/")) throw new EstudioError("Não foi possível salvar a imagem enviada.", 500);
      return publicUrl;
    })
  );
}

/** Texto da IA em JSON validado pelo schema. */
function lerJson<S extends z.ZodTypeAny>(textoBruto: string, schema: S): z.output<S> {
  const texto = textoBruto.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const inicio = texto.search(/[[{]/);
  let bruto: unknown;
  try {
    bruto = JSON.parse(inicio > 0 ? texto.slice(inicio) : texto);
  } catch {
    throw new EstudioError("A IA devolveu uma resposta fora do formato. Tente de novo.", 502);
  }
  const ok = schema.safeParse(bruto);
  if (!ok.success) throw new EstudioError("A IA devolveu uma resposta incompleta. Tente de novo.", 502);
  return ok.data;
}

/** Chamada ao Gemini que devolve JSON validado. Aceita imagens e, opcionalmente, busca no Google. */
async function geminiJson<S extends z.ZodTypeAny, T = z.output<S>>(
  feature: string,
  partes: Part[],
  schema: S,
  opcoes: { busca?: boolean; ctx?: Ctx; timeoutMs?: number } = {}
): Promise<T> {
  const r = await GeminiMultiProvider.executeWithFailover<T>(
    {
      feature,
      model: MODELO_TEXTO(),
      operationId: `estudio_${feature.toLowerCase()}_${Date.now()}`,
      workspaceId: opcoes.ctx?.workspaceId,
      userId: opcoes.ctx?.userId,
      timeoutMs: opcoes.timeoutMs ?? 90000,
    },
    async (apiKey, modelo) => {
      const ai = new GoogleGenAI({ apiKey });
      const pedir = (model: string) =>
        ai.models.generateContent({
          model,
          contents: [{ role: "user", parts: partes }],
          // A busca do Google não aceita responseMimeType JSON: o formato vai pedido no texto.
          config: opcoes.busca ? { tools: [{ googleSearch: {} }] } : { responseMimeType: "application/json" },
        });
      const resposta = await pedir(modelo);
      return {
        data: lerJson(resposta.text || "", schema) as T,
        tokens: {
          inputTokens: resposta.usageMetadata?.promptTokenCount || 0,
          outputTokens: resposta.usageMetadata?.candidatesTokenCount || 0,
        },
      };
    }
  );
  return r.data;
}

// ---------------- Criar imagem ----------------

/** Resolve estética pessoal e personagem e monta o prompt final (sem IA). */
async function resolverPrompt(entrada: GerarImagemEntrada, ctx: Ctx) {
  let estetica: Parameters<typeof montarPromptEstudio>[0]["estetica"] = entrada.estetica;
  const doCatalogo = ESTETICAS.find((e) => e.id === entrada.estetica && !e.somenteEdicao);
  let estiloUrl: string | null = doCatalogo ? capaCatalogo("est", doCatalogo.id) : null;
  if (entrada.estetica.startsWith("minha:")) {
    const minha = await db.estudioEstetica.findFirst({ where: { id: entrada.estetica.slice(6), workspaceId: ctx.workspaceId } });
    if (!minha) throw new EstudioError("Estética não encontrada.", 404);
    estetica = { nome: minha.nome, dados: minha.dados as DadosEstetica };
    estiloUrl = minha.capaUrl;
  }

  const personagem = entrada.personagemId
    ? await db.estudioPersonagem.findFirst({ where: { id: entrada.personagemId, workspaceId: ctx.workspaceId } })
    : null;
  if (entrada.personagemId && !personagem) throw new EstudioError("Personagem não encontrado.", 404);
  const fotosPersonagem = personagem ? (personagem.referencias as string[]) : [];

  let montado: ReturnType<typeof montarPromptEstudio>;
  try {
    montado = montarPromptEstudio({
      cena: entrada.cena,
      estetica,
      angulo: entrada.angulo,
      estranhezas: entrada.estranhezas,
      formato: entrada.formato,
      qtdReferencias: entrada.referencias.length,
      personagem: personagem ? { nome: personagem.nome, descricao: personagem.descricao, qtdFotos: fotosPersonagem.length } : null,
    });
  } catch (e) {
    throw new EstudioError((e as Error).message);
  }

  return { montado, personagem, fotosPersonagem, estiloUrl };
}

const promptGeradoSchema = z.object({
  prompt: z.string().trim().min(1).max(6000),
  negativo: z.string().trim().max(2000).default(""),
  /** O que foi aproveitado de cada imagem, em pt-BR, para o usuário conferir. */
  referencias: z.array(z.string().trim().max(400)).max(10).default([]),
  titulo: z.string().trim().max(200).default(""),
  enquadramento: z.string().trim().max(400).default(""),
  lente: z.string().trim().max(400).default(""),
  luz: z.string().trim().max(600).default(""),
  composicao: z.string().trim().max(600).default(""),
});

/** Garante o trecho no prompt: se o Gemini o diluiu, ele volta no início. */
function garantirTrecho(prompt: string, trecho: string) {
  if (!trecho) return prompt;
  const chave = trecho.toLowerCase().slice(0, 40);
  return prompt.toLowerCase().includes(chave) ? prompt : `${trecho}. ${prompt}`;
}

/** Como o applyCaptureStylePrefix do prompt-engine: o descritor da estética abre o prompt, sempre. */
function abrirComEstilo(prompt: string, estilo: string) {
  if (!estilo) return prompt;
  const sem = prompt.replace(new RegExp(`${estilo.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\.?\\s*`, "i"), "");
  return `${estilo}. ${sem}`;
}

/**
 * Prompt pronto para copiar: o Gemini escreve a partir das escolhas do Estúdio.
 * Devolve texto simples e o JSON no formato `image_prompt` do Tomadix (prompt-engine).
 */
export async function gerarPrompt(entrada: GerarImagemEntrada, ctx: Ctx) {
  const { montado, fotosPersonagem, estiloUrl } = await resolverPrompt(entrada, ctx);
  const imagens = await Promise.all([...fotosPersonagem, ...entrada.referencias].map(paraInline));
  const estilo = await imagemEstilo(estiloUrl);
  const r = await geminiJson(
    "ESTUDIO_PROMPT",
    [
      ...imagens.map((i) => ({ inlineData: i })),
      ...(estilo ? [{ inlineData: estilo }] : []),
      {
        text: `You are a prompt writer for AI image models (Nano Banana, FLUX, Midjourney).
Rewrite the brief below into ONE English image prompt (100-200 words) for Nano Banana: a natural descriptive paragraph, not a keyword list.
Use only positive descriptions of what the image looks like; never write negations or lists of things to avoid ("no X", "without X", "avoid X") in the prompt, they belong only in "negativo".
${montado.estilo ? `MANDATORY VISUAL STYLE (same rule as Tomadix capture styles): the prompt MUST OPEN with the VISUAL STYLE below, word for word. This style REPLACES any cinematic or polished-photo wording: leave out every word about cinematic, volumetric or beautiful lighting, high resolution, sharpness, detail or color grading. Describe the image AS IF it had really been captured/made in that medium: the prompt and the fields "enquadramento", "lente" and "luz" must all describe that medium (its camera, its light, its colors, its defects), never a clean modern look. Do not add any lighting or mood sentence that contradicts or softens the style. Describe the colors and textures of people and objects as that medium renders them (faded, shifted, smeared, grainy), never as vivid, crisp or detailed. Put every NEGATIVE HINT in "negativo".` : ""}
${montado.camera ? `Right after the style, state the CAMERA below word for word.` : ""}
Then: subject and action, setting, details. Keep EVERY other directive of the brief (oddities, aspect ratio, character identity). Do not add text overlays, captions or watermarks.
${estilo ? `The LAST attached image is the STYLE EXAMPLE of the chosen aesthetic (it is not one of the visual references). Study it and describe its look CONCRETELY in the prompt (color cast, contrast, fading, grain, sharpness, lens, lighting quality, medium/era), never its content.` : ""}
${imagens.length ? `The first ${imagens.length} attached image(s) are the visual references the brief mentions, in that order. Analyze each one like a cinematographer and EXTRACT its visual references: subject appearance (face, hair, body, wardrobe), setting, lighting, color palette, lens/framing, texture and mood.
Write what must be kept from them EXPLICITLY into the prompt, so it works in another tool WITHOUT attaching the images. Do not write "the attached image" or "reference image". If an image's style conflicts with the VISUAL STYLE, the VISUAL STYLE wins; keep the image's subject and composition.` : ""}
Return ONLY JSON:
{"prompt": string, "negativo": string (English comma-separated negative prompt),
 "referencias": string[] (one short line in Brazilian Portuguese per attached image saying what was taken from it, e.g. "Imagem 1: rosto, cabelo grisalho e jaqueta de couro"; [] if no images),
 "titulo": string (short descriptive title in Brazilian Portuguese),
 "enquadramento": string (English shot type/framing), "lente": string (English lens/optics), "luz": string (English lighting setup),
 "composicao": string (English composition details)}

VISUAL STYLE: ${montado.estilo || "-"}
CAMERA: ${montado.camera || "-"}

BRIEF:
${montado.prompt}

NEGATIVE HINTS:
${montado.negativo || "-"}`,
      },
    ],
    promptGeradoSchema,
    { ctx }
  );

  const comCamera = garantirTrecho(r.prompt, montado.camera);
  // O Gemini às vezes cola a frase seguinte na câmera, sem ponto.
  const prompt = abrirComEstilo(montado.camera ? comCamera.replace(`${montado.camera} `, `${montado.camera}. `) : comCamera, montado.estilo);
  // O Gemini costuma repetir as dicas de negativo: junta e tira os termos duplicados.
  const negativo = [...new Set(`${r.negativo}, ${montado.negativo}`.split(",").map((s) => s.trim()).filter(Boolean))].join(", ");
  const json = imagePromptOutputSchema.parse({
    schemaVersion: "1.0",
    type: "image_prompt",
    targetTool: "generic",
    title: r.titulo,
    aspectRatio: entrada.formato,
    promptText: prompt,
    negativePromptText: negativo,
    cinematography: { shotType: r.enquadramento || montado.camera, lens: r.lente, lighting: r.luz },
    artisticStyle: montado.estilo,
    compositionDetails: r.composicao,
  });
  return { prompt, negativo, referencias: r.referencias, json, estiloImagem: estilo ? estiloUrl : null };
}

export async function gerarImagem(entrada: GerarImagemEntrada, ctx: Ctx) {
  const { montado, personagem, fotosPersonagem, estiloUrl } = await resolverPrompt(entrada, ctx);

  const modelo = entrada.modelo || MODELO_PADRAO;
  const usaGemini = modelo.startsWith("gemini-");
  // Ordem das imagens = ordem descrita no prompt: personagem primeiro, depois referências da cena.
  const imagens = [...fotosPersonagem, ...entrada.referencias];

  if (!usaGemini) {
    const cfg = await db.imageModelConfig.findFirst({
      where: { modelId: modelo, isEnabled: true, providerConfig: { providerId: "pollinations" } },
      select: { name: true, supportsReferenceImage: true },
    });
    if (!cfg) throw new EstudioError("Modelo de imagem indisponível. Escolha outro na lista.");
    // Pollinations recebe uma única imagem de referência por geração.
    if (imagens.length && !cfg.supportsReferenceImage)
      throw new EstudioError(`O modelo ${cfg.name} não aceita imagem de referência. Escolha outro modelo ou remova as imagens.`);
    if (imagens.length > 1)
      throw new EstudioError(`O modelo ${cfg.name} aceita só 1 imagem${personagem ? " (o personagem já conta como uma)" : ""}. Use um modelo Nano Banana para várias.`);
  }
  const referencias = usaGemini ? await Promise.all(imagens.map(paraInline)) : [];
  // Nano Banana recebe a imagem de exemplo da estética como referência de estilo (o texto sozinho não segura o visual).
  const estilo = usaGemini ? await imagemEstilo(estiloUrl) : null;
  if (estilo) referencias.push(estilo);

  const r = await ImageGenerationService.generateDirectImage({
    workspaceId: ctx.workspaceId,
    userId: ctx.userId,
    providerId: usaGemini ? "gemini" : "pollinations",
    model: modelo,
    prompt: estilo ? `${montado.prompt}\n${AVISO_ESTILO}` : montado.prompt,
    negativePrompt: montado.negativo || undefined,
    aspectRatio: entrada.formato,
    referenceImages: referencias,
    referenceImageUrl: usaGemini ? undefined : imagens[0],
    skipEnrichment: true,
    degradeImage: false,
    // A estética só fica igual à miniatura com o filtro aplicado por código (o modelo sempre gera nítido e limpo).
    posProcessar: temFiltro(entrada.estetica) ? (b) => aplicarFiltroEstetica(b, entrada.estetica) : undefined,
    metadata: {
      origem: "estudio",
      cena: entrada.cena,
      estetica: entrada.estetica,
      angulo: entrada.angulo,
      estranhezas: entrada.estranhezas,
      formato: entrada.formato,
      personagemId: entrada.personagemId || null,
    },
  });
  return { imagem: r.image, creditos: r.credits };
}

// ---------------- Galeria e Inspirações ----------------

export async function listarGaleria(ctx: Ctx, cursor?: string) {
  const itens = await db.generatedImage.findMany({
    where: { workspaceId: ctx.workspaceId, status: "SUCCEEDED" },
    orderBy: { createdAt: "desc" },
    take: 41,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: { id: true, imageUrl: true, prompt: true, modelId: true, metadata: true, createdAt: true, estudioInspiracao: { select: { id: true } } },
  });
  const temMais = itens.length > 40;
  return {
    itens: itens.slice(0, 40).map(({ estudioInspiracao, ...i }) => ({ ...i, publicada: Boolean(estudioInspiracao) })),
    proximo: temMais ? itens[39].id : null,
  };
}

export async function apagarImagem(id: string, ctx: Ctx) {
  const img = await db.generatedImage.findFirst({ where: { id, workspaceId: ctx.workspaceId } });
  if (!img) throw new EstudioError("Imagem não encontrada.", 404);
  await ImageStorageService.deleteImage(img.imageUrl);
  await db.generatedImage.delete({ where: { id } });
}

export async function publicarInspiracao(imageId: string, publicar: boolean, ctx: Ctx) {
  const img = await db.generatedImage.findFirst({ where: { id: imageId, workspaceId: ctx.workspaceId }, select: { id: true } });
  if (!img) throw new EstudioError("Imagem não encontrada.", 404);
  if (publicar) await db.estudioInspiracao.upsert({ where: { imageId }, create: { imageId }, update: {} });
  else await db.estudioInspiracao.deleteMany({ where: { imageId } });
}

/** Feed público: só imagem, cena e estética — nunca dados de quem publicou. */
export async function feedInspiracoes(cursor?: string) {
  const itens = await db.estudioInspiracao.findMany({
    orderBy: { createdAt: "desc" },
    take: 31,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
    select: { id: true, createdAt: true, image: { select: { imageUrl: true, metadata: true } } },
  });
  const temMais = itens.length > 30;
  return {
    itens: itens.slice(0, 30).map((i) => {
      const meta = (i.image.metadata || {}) as Record<string, unknown>;
      return {
        id: i.id,
        imageUrl: i.image.imageUrl,
        cena: typeof meta.cena === "string" ? meta.cena : "",
        estetica: typeof meta.estetica === "string" && !meta.estetica.startsWith("minha:") ? meta.estetica : null,
        formato: typeof meta.formato === "string" ? meta.formato : null,
      };
    }),
    proximo: temMais ? itens[29].id : null,
  };
}

// ---------------- Estéticas pessoais ----------------

const esteticaGeradaSchema = dadosEsteticaSchema.extend({
  nome: z.string().trim().min(1).max(80),
  descricao: z.string().trim().max(400).default(""),
});

/** Lê as imagens e descreve o "jeito" delas em campos reaproveitáveis no prompt. Ainda não salva. */
export async function analisarEstetica(imagens: string[], ctx: Ctx) {
  const inline = await Promise.all(imagens.map(paraInline));
  return geminiJson(
    "ESTUDIO_ESTETICA",
    [
      ...inline.map((i) => ({ inlineData: i })),
      {
        text: `Analyze the shared visual look of these ${inline.length} image(s) — ignore the subjects, describe only the photographic/artistic style so it can be applied to new, unrelated scenes.
Return ONLY a JSON object with:
- "nome": short catchy name in Brazilian Portuguese (max 4 words)
- "descricao": one sentence in Brazilian Portuguese describing the look
- "estilo": one dense English sentence describing medium, era and style
- "realismo": English, e.g. "photorealistic", "stylized 3D", "painterly"
- "paleta": 5 English color names
- "luz": 3 English lighting descriptors
- "texturas": up to 5 English texture/grain/lens descriptors
- "camera": English camera/lens/format description
- "clima": 3 English mood words
- "prompt_base": English prompt fragment (max 60 words) that reproduces this look
- "prompt_negativo": English comma-separated things that would break this look`,
      },
    ],
    esteticaGeradaSchema,
    { ctx }
  );
}

export async function criarEstetica(dados: { nome: string; descricao?: string; dados: DadosEstetica; capa?: string }, ctx: Ctx) {
  const capaUrl = dados.capa ? (await salvarFotos([dados.capa], ctx))[0] : null;
  return db.estudioEstetica.create({
    data: { workspaceId: ctx.workspaceId, userId: ctx.userId, nome: dados.nome, descricao: dados.descricao || "", dados: dados.dados, capaUrl },
  });
}

export const listarEsteticas = (ctx: Ctx) =>
  db.estudioEstetica.findMany({ where: { workspaceId: ctx.workspaceId }, orderBy: { createdAt: "desc" } });

export async function apagarEstetica(id: string, ctx: Ctx) {
  const e = await db.estudioEstetica.findFirst({ where: { id, workspaceId: ctx.workspaceId } });
  if (!e) throw new EstudioError("Estética não encontrada.", 404);
  await db.estudioEstetica.delete({ where: { id } });
  if (e.capaUrl) await ImageStorageService.deleteImage(e.capaUrl);
}

// ---------------- Personagens ----------------

export async function criarPersonagem(dados: { nome: string; descricao?: string; fotos: string[] }, ctx: Ctx) {
  const referencias = await salvarFotos(dados.fotos, ctx);
  return db.estudioPersonagem.create({
    data: { workspaceId: ctx.workspaceId, userId: ctx.userId, nome: dados.nome, descricao: dados.descricao || "", referencias },
  });
}

export const listarPersonagens = (ctx: Ctx) =>
  db.estudioPersonagem.findMany({ where: { workspaceId: ctx.workspaceId }, orderBy: { createdAt: "desc" } });

export async function apagarPersonagem(id: string, ctx: Ctx) {
  const p = await db.estudioPersonagem.findFirst({ where: { id, workspaceId: ctx.workspaceId } });
  if (!p) throw new EstudioError("Personagem não encontrado.", 404);
  await db.estudioPersonagem.delete({ where: { id } });
  await Promise.all((p.referencias as string[]).map((u) => ImageStorageService.deleteImage(u)));
}

// ---------------- Máquina de Ideias ----------------

const CATEGORIAS = ["brasil", "mundo", "tecnologia", "memes", "insolito", "cultura", "calendario"] as const;

const cenaIdeiaSchema = z.object({
  titulo: z.string().max(200),
  acao: z.string().max(1000),
  prompt: z.string().max(4000),
});
const ideiaSchema = z.object({
  id: z.string().max(120),
  categoria: z.enum(CATEGORIAS),
  titulo: z.string().max(300),
  gancho: z.string().max(1000),
  resumo: z.string().max(2000).default(""),
  fontes: z.array(z.string().max(500)).max(5).default([]),
  cenas: z.array(cenaIdeiaSchema).min(3).max(6),
});
const loteSchema = z.object({ ideias: z.array(ideiaSchema).min(5).max(40) });
export type IdeiaEstudio = z.infer<typeof ideiaSchema>;

/** Semana ISO (ex.: "2026-W50"). */
export function semanaIso(d = new Date()): string {
  const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dia = t.getUTCDay() || 7;
  t.setUTCDate(t.getUTCDate() + 4 - dia);
  const inicioAno = new Date(Date.UTC(t.getUTCFullYear(), 0, 1));
  const semana = Math.ceil(((t.getTime() - inicioAno.getTime()) / 86400000 + 1) / 7);
  return `${t.getUTCFullYear()}-W${String(semana).padStart(2, "0")}`;
}

// Evita duas gerações do mesmo lote ao mesmo tempo neste processo.
let gerandoLote: Promise<unknown> | null = null;

/** Lote da semana: gerado uma vez (com busca no Google) e reaproveitado por todos. */
export async function ideiasDaSemana(ctx: Ctx) {
  const semana = semanaIso();
  const existente = await db.estudioIdeiaLote.findUnique({ where: { semana_idioma: { semana, idioma: "pt" } } });
  const dadosExistentes = existente?.dados as { ideias: IdeiaEstudio[]; semBusca?: boolean } | undefined;
  // Lote feito sem busca no Google vale só 1 dia: depois tenta a busca de novo.
  const vencido = dadosExistentes?.semBusca && Date.now() - existente!.createdAt.getTime() > 86400000;
  if (existente && dadosExistentes && !vencido)
    return { semana, ideias: dadosExistentes.ideias, geradoEm: existente.createdAt, semBusca: Boolean(dadosExistentes.semBusca) };

  gerandoLote ??= (async () => {
    const hoje = new Date().toISOString().slice(0, 10);
    const pedir = (busca: boolean) => geminiJson(
      "ESTUDIO_IDEIAS",
      [{
        text: `Hoje é ${hoje}. ${busca ? "Pesquise no Google o que está em alta NESTA semana" : "Com base no que você sabe sobre temas recorrentes e datas desta época do ano"} e crie ideias de vídeos curtos virais (Reels/TikTok) feitos com imagens de IA.
Crie 3 ideias para cada categoria: brasil (assunto em alta no Brasil), mundo, tecnologia, memes, insolito (notícia bizarra real), cultura (filmes, séries, música, famosos) e calendario (data comemorativa ou evento dos próximos 14 dias).
Cada ideia vira uma mini-história em 5 cenas, com humor ou absurdo, sem ofender pessoas reais, sem violência gráfica.
Responda SOMENTE com JSON, sem texto antes ou depois, neste formato:
{"ideias":[{"id":"slug-curto-unico","categoria":"brasil|mundo|tecnologia|memes|insolito|cultura|calendario","titulo":"título curto em português","gancho":"frase de abertura que prende em 2 segundos","resumo":"por que está em alta (1-2 frases)","fontes":["url"],"cenas":[{"titulo":"nome da cena","acao":"o que acontece, em português","prompt":"English image prompt for the first frame, detailed, no text in image"}]}]}`,
      }],
      loteSchema,
      { busca, ctx, timeoutMs: 180000 }
    );
    let lote: z.infer<typeof loteSchema> & { semBusca?: boolean };
    try {
      lote = await pedir(true);
    } catch (e) {
      // Busca no Google indisponível (comum no plano gratuito): gera sem busca.
      console.warn("[estudio] ideias sem busca:", (e as Error)?.message?.slice(0, 160));
      const semBusca = await pedir(false);
      // Sem busca, "fontes" seriam links inventados: descarta.
      lote = { ideias: semBusca.ideias.map((i) => ({ ...i, fontes: [] })), semBusca: true };
    }
    await db.estudioIdeiaLote.upsert({
      where: { semana_idioma: { semana, idioma: "pt" } },
      create: { semana, idioma: "pt", dados: lote },
      update: { dados: lote, createdAt: new Date() },
    });
    return lote;
  })().finally(() => {
    gerandoLote = null;
  });

  const lote = (await gerandoLote) as z.infer<typeof loteSchema> & { semBusca?: boolean };
  return { semana, ideias: lote.ideias, geradoEm: new Date(), semBusca: Boolean(lote.semBusca) };
}

export async function salvarIdeia(ideia: Record<string, unknown>, ctx: Ctx) {
  // Clique duplo ou duas abas não criam a mesma ideia duas vezes.
  const ja = await db.estudioIdeiaSalva.findFirst({ where: { workspaceId: ctx.workspaceId, ideia: { path: ["id"], equals: String(ideia.id) } } });
  if (ja) return ja;
  return db.estudioIdeiaSalva.create({ data: { workspaceId: ctx.workspaceId, userId: ctx.userId, ideia: ideia as object } });
}

export const listarIdeiasSalvas = (ctx: Ctx) =>
  db.estudioIdeiaSalva.findMany({ where: { workspaceId: ctx.workspaceId }, orderBy: { createdAt: "desc" } });

export async function apagarIdeiaSalva(id: string, ctx: Ctx) {
  const { count } = await db.estudioIdeiaSalva.deleteMany({ where: { id, workspaceId: ctx.workspaceId } });
  if (!count) throw new EstudioError("Ideia não encontrada.", 404);
}
