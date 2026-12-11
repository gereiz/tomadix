import { z } from "zod";
import { FORMATOS } from "./estudio.catalog";

// ~7 MB de imagem em base64.
const MAX_DATA_URL = 10_000_000;

/** Imagem enviada pelo navegador (data URL) ou já salva na galeria (/generated-images/...). */
export const imagemEntrada = z
  .string()
  .max(MAX_DATA_URL, "Imagem grande demais (máx. 7 MB).")
  .refine(
    (v) => /^data:image\/(png|jpe?g|webp);base64,[A-Za-z0-9+/=]+$/.test(v) || /^\/generated-images\/[\w/.-]+$/.test(v),
    "Formato de imagem não aceito. Use PNG, JPG ou WebP."
  );

export const gerarImagemSchema = z.object({
  cena: z.string().trim().min(1, "Descreva a cena.").max(10_000, "A cena passa de 10.000 caracteres."),
  referencias: z.array(imagemEntrada).max(5, "Use no máximo 5 imagens de referência.").default([]),
  personagemId: z.string().trim().min(1).nullable().optional(),
  /** id do catálogo ou "minha:<id>" para estética pessoal. */
  estetica: z.string().trim().min(1).max(80),
  angulo: z.string().trim().max(40).optional(),
  estranhezas: z
    .array(z.object({ id: z.string().trim().max(40), alvo: z.string().trim().max(200).optional() }))
    .max(3, "Escolha até 3 estranhezas.")
    .default([]),
  formato: z.enum(FORMATOS),
  /** Id do modelo: "gemini-..." usa o Gemini; os demais, o Pollinations (lista de /api/estudio/modelos). */
  modelo: z.string().trim().min(1).max(160).optional(),
});
export type GerarImagemEntrada = z.infer<typeof gerarImagemSchema>;

const textoLista = z.array(z.string().trim().max(200)).max(12).optional();

export const dadosEsteticaSchema = z.object({
  estilo: z.string().trim().max(600).optional(),
  realismo: z.string().trim().max(200).optional(),
  paleta: textoLista,
  luz: textoLista,
  texturas: textoLista,
  camera: z.string().trim().max(400).optional(),
  clima: textoLista,
  prompt_base: z.string().trim().max(2000).optional(),
  prompt_negativo: z.string().trim().max(1000).optional(),
});

export const importarEsteticaSchema = z.object({
  nome: z.string().trim().min(1, "Dê um nome à estética.").max(80),
  descricao: z.string().trim().max(400).optional().default(""),
  dados: dadosEsteticaSchema,
});

export const analisarEsteticaSchema = z.object({
  imagens: z.array(imagemEntrada).min(1, "Envie pelo menos 1 imagem.").max(5, "Use no máximo 5 imagens."),
});

export const criarPersonagemSchema = z.object({
  nome: z.string().trim().min(1, "Dê um nome ao personagem.").max(60),
  descricao: z.string().trim().max(400).optional().default(""),
  fotos: z.array(imagemEntrada).min(1, "Envie pelo menos 1 foto.").max(5, "Use no máximo 5 fotos."),
});

export const inspiracaoSchema = z.object({
  imageId: z.string().trim().min(1),
  publicar: z.boolean(),
});

export const salvarIdeiaSchema = z.object({
  ideia: z.object({
    id: z.string().max(120),
    titulo: z.string().max(300),
    gancho: z.string().max(1000).optional(),
    cenas: z.array(z.object({ titulo: z.string().max(200), acao: z.string().max(1000), prompt: z.string().max(4000) })).max(10),
  }).passthrough(),
});
