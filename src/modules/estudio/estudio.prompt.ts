import { ANGULOS, ESTETICAS, ESTRANHEZAS, type Formato } from "./estudio.catalog";

/** Estética pessoal salva (EstudioEstetica.dados). Todos os campos são texto livre do usuário. */
export type DadosEstetica = {
  estilo?: string;
  realismo?: string;
  paleta?: string[];
  luz?: string[];
  texturas?: string[];
  camera?: string;
  clima?: string[];
  prompt_base?: string;
  prompt_negativo?: string;
};

export type EntradaPrompt = {
  cena: string;
  /** id do catálogo ou dados de uma estética pessoal. */
  estetica: string | { nome: string; dados: DadosEstetica };
  angulo?: string;
  estranhezas?: { id: string; alvo?: string }[];
  formato: Formato;
  qtdReferencias: number;
  personagem?: { nome: string; descricao?: string; qtdFotos: number } | null;
};

const lista = (v?: string[]) => (v && v.length ? v.join(", ") : "");

/**
 * Estéticas de foto/vídeo antigos ou amadores. Como nos estilos de captura do prompt-engine, o negativo
 * barra o acabamento moderno que os modelos aplicam por padrão.
 */
const CAPTURA_REAL = new Set(["fita95", "sol-velho", "filme-sol", "clipe90", "tubo80", "lavado", "madrugada", "flash", "pastel", "frio-roxo", "palco", "anos70", "meio-dia", "fita-quente", "ouro-escuro", "negativo80", "digital2000", "sem-saturacao"]);
// Termos como "print" e "snapshot" fazem o gerador desenhar a foto física com moldura.
const NEGATIVO_CAPTURA = "cinematic lighting, color grading, studio lighting, HDR, sharp 4k, crisp ultra HD, clean modern digital photo, clean CGI render, perfect composition, commercial look, photo border, white frame, picture frame, rounded corners, polaroid frame, photo of a photo";

function trechoEstetica(e: EntradaPrompt["estetica"]): { trecho: string; negativo: string; edicao: boolean } {
  if (typeof e === "string") {
    const item = ESTETICAS.find((x) => x.id === e);
    const negativo = [item?.negativo, CAPTURA_REAL.has(e) && NEGATIVO_CAPTURA].filter(Boolean).join(", ");
    return { trecho: item?.trecho || "", negativo, edicao: Boolean(item?.somenteEdicao) };
  }
  const d = e.dados;
  const partes = [
    d.estilo,
    d.realismo && `realism: ${d.realismo}`,
    lista(d.paleta) && `color palette: ${lista(d.paleta)}`,
    lista(d.luz) && `lighting: ${lista(d.luz)}`,
    lista(d.texturas) && `textures: ${lista(d.texturas)}`,
    d.camera && `camera: ${d.camera}`,
    lista(d.clima) && `mood: ${lista(d.clima)}`,
    d.prompt_base,
  ].filter(Boolean);
  return { trecho: partes.join(", "), negativo: d.prompt_negativo || "", edicao: false };
}

/**
 * Monta o prompt final enviado ao modelo de imagem. As imagens de referência vão antes do texto,
 * na ordem: fotos do personagem, depois referências da cena.
 */
/** `estilo` e `camera` vão à parte para quem reescreve o prompt (Gemini) não diluí-los. */
export function montarPromptEstudio(e: EntradaPrompt): { prompt: string; negativo: string; estilo: string; camera: string } {
  const cena = e.cena.trim();
  if (!cena) throw new Error("Descreva a cena.");
  const est = trechoEstetica(e.estetica);
  const angulo = ANGULOS.find((a) => a.id === e.angulo);
  const estranhezas = (e.estranhezas || [])
    .map((s) => ({ item: ESTRANHEZAS.find((x) => x.id === s.id), alvo: s.alvo?.trim() }))
    .filter((s) => s.item);

  // Modo edição: só altera o pedido na imagem anexada, sem impor estética.
  if (est.edicao) {
    if (!e.qtdReferencias) throw new Error("A opção “Sem estética” precisa de uma imagem anexada.");
    return {
      prompt: [
        "Edit the attached image. Change only what is requested below and keep everything else identical: same people, faces, clothing, framing, lighting, colors and style.",
        `Requested change: ${cena}`,
        `Keep aspect ratio ${e.formato}.`,
      ].join("\n"),
      negativo: "",
      estilo: "",
      camera: "",
    };
  }

  const fotosPersonagem = e.personagem?.qtdFotos || 0;
  // A estética abre o prompt: no fim, os modelos tendem a ignorá-la e cair no fotorrealista moderno.
  const linhas = [
    est.trecho && `Visual style (highest priority, the whole image must look like this): ${est.trecho}.`,
    angulo?.trecho && `Camera: ${angulo.trecho}.`,
    "A single still frame for a short viral video.",
    `Scene: ${cena}`,
    e.personagem &&
      `Main character "${e.personagem.nome}": keep exactly the same face, identity, body type and hair as the person in the first ${fotosPersonagem} reference image(s).${e.personagem.descricao ? ` ${e.personagem.descricao}` : ""}`,
    e.qtdReferencias > 0 &&
      `Use the ${e.qtdReferencias} following reference image(s) for the scene: match the people, objects, places or style shown in them.`,
    ...estranhezas.map(
      (s) => `Absurd twist (play it completely straight, nobody in the scene finds it strange): ${s.alvo ? s.alvo : "the main character"} — ${s.item!.trecho}.`
    ),
    // Nano Banana segue descrições positivas; listar o que evitar ("sharp 4k", "border") puxa esses termos para a imagem.
    CAPTURA_REAL.has(String(e.estetica)) && "The picture fills the entire frame edge to edge.",
    `Aspect ratio ${e.formato}. Natural expressions, coherent anatomy, no text, no captions, no watermark, no logos.`,
  ];

  return {
    prompt: linhas.filter(Boolean).join("\n"),
    negativo: ["text, watermark, logo, extra fingers, deformed hands", est.negativo].filter(Boolean).join(", "),
    estilo: est.trecho,
    camera: angulo?.trecho || "",
  };
}
