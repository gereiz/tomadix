import sharp, { type OverlayOptions } from "sharp";
import { vhsImage, vintageImage } from "@/modules/image-generation/image-degrade";

/**
 * Filtros por estética, aplicados com código. O modelo de imagem gera sempre nítido e "bonito";
 * o filtro leva a imagem ao visual da miniatura da estética. Cada receita foi calibrada olhando a miniatura.
 * Estéticas que não são foto (3D, anime, pintura) recebem só a cor e a textura: um filtro não redesenha a imagem.
 */
export interface ReceitaFiltro {
  /** Reduz para esta fração e reamplia: macia (0,6) ou baixa resolução (0,4). */
  escala?: number;
  desfoque?: number;
  /** Mediana em px: transforma detalhe em manchas (pintura, anime, 3D). */
  mediana?: number;
  /** Posteriza em N níveis por canal. */
  niveis?: number;
  saturacao?: number;
  brilho?: number;
  /** Multiplicador e soma por canal RGB (contraste, preto levantado, tom). */
  mult?: [number, number, number];
  soma?: [number, number, number];
  nitidez?: boolean;
  /** Deslocamento do vermelho (direita) e do azul (esquerda), em px na saída. */
  franja?: number;
  /** Escurecimento das linhas horizontais (0 a 1). */
  linhas?: number;
  /** Brilho difuso nas áreas claras (0 a 1). */
  halo?: number;
  /** Escurecimento das bordas (0 a 1). */
  vinheta?: number;
  /** Desvio do grão (0 a 255) e tamanho do grão (1 = ruído digital, 2 = grão de filme). */
  grao?: number;
  graoTamanho?: 1 | 2;
}

export const RECEITAS: Record<string, ReceitaFiltro> = {
  "filme-sol": { desfoque: 0.6, saturacao: 1.18, mult: [0.95, 0.91, 0.9], soma: [16, 13, 22], halo: 0.15, grao: 10, graoTamanho: 2 },
  clipe90: { desfoque: 0.7, brilho: 0.82, saturacao: 0.74, mult: [0.95, 0.87, 0.91], soma: [16, 11, 15], grao: 9, graoTamanho: 2, vinheta: 0.25 },
  tubo80: { escala: 0.4, saturacao: 1.6, mult: [1.02, 0.95, 1.03], soma: [4, 0, 6], franja: 3, linhas: 0.18, halo: 0.3, grao: 4 },
  sonho: { desfoque: 0.6, saturacao: 0.8, mult: [0.84, 0.84, 0.88], soma: [30, 24, 28], halo: 0.25, grao: 2, graoTamanho: 2 },
  lavado: { escala: 0.6, saturacao: 0.65, mult: [0.76, 0.88, 0.82], soma: [22, 40, 32], grao: 6, graoTamanho: 2 },
  madrugada: { escala: 0.5, brilho: 0.5, saturacao: 0.6, mult: [0.78, 0.74, 0.68], soma: [8, 6, 4], grao: 14, vinheta: 0.4 },
  flash: { escala: 0.7, saturacao: 1.15, mult: [1.12, 1.04, 0.95], soma: [-6, -8, -8], vinheta: 0.6, grao: 7, graoTamanho: 2 },
  celular: { saturacao: 1.08, mult: [1.04, 1.04, 1.04], soma: [-4, -4, -4], nitidez: true, grao: 2 },
  pastel: { escala: 0.7, saturacao: 0.6, brilho: 1.1, mult: [0.78, 0.76, 0.76], soma: [52, 42, 44], grao: 3, graoTamanho: 2 },
  "frio-roxo": { brilho: 0.85, saturacao: 0.9, mult: [0.95, 0.84, 1.12], soma: [8, 0, 16], grao: 9, vinheta: 0.3 },
  revista: { saturacao: 1.3, brilho: 1.03, mult: [1.12, 1.12, 1.12], soma: [-14, -14, -14], nitidez: true },
  cinema: { brilho: 0.85, saturacao: 1.05, mult: [1.16, 1.0, 0.9], soma: [-22, -2, 14], halo: 0.15, vinheta: 0.55, grao: 5, graoTamanho: 2 },
  glamour: { brilho: 0.75, mult: [1.12, 0.98, 0.8], soma: [-4, -6, -8], halo: 0.25, vinheta: 0.6, grao: 3, graoTamanho: 2 },
  animacao3d: { mediana: 5, saturacao: 1.35, brilho: 1.04, mult: [1.06, 1.0, 0.92], soma: [2, 0, 0], halo: 0.2 },
  palco: { escala: 0.7, saturacao: 1.2, mult: [1.14, 0.96, 0.98], soma: [2, -2, 2], vinheta: 0.4, grao: 6, graoTamanho: 2 },
  pintura: { mediana: 9, niveis: 20, brilho: 0.9, saturacao: 1.05, mult: [1.12, 1.0, 0.8], soma: [-6, -6, -8], vinheta: 0.5, grao: 6, graoTamanho: 2 },
  anos70: { escala: 0.6, saturacao: 0.8, mult: [0.95, 0.9, 0.7], soma: [24, 20, 12], grao: 6, graoTamanho: 2, vinheta: 0.2 },
  "meio-dia": { brilho: 1.08, saturacao: 1.25, mult: [1.18, 1.18, 1.18], soma: [-20, -20, -20], grao: 4, graoTamanho: 2 },
  "fita-quente": { escala: 0.6, desfoque: 0.8, saturacao: 1.5, mult: [1.18, 1.1, 1.0], soma: [-12, -14, -14], vinheta: 0.4, grao: 6, graoTamanho: 2 },
  "ouro-escuro": { escala: 0.7, brilho: 0.75, mult: [1.15, 0.95, 0.65], soma: [6, 0, -4], vinheta: 0.55, grao: 5, graoTamanho: 2 },
  negativo80: { escala: 0.6, saturacao: 0.88, mult: [0.94, 0.92, 0.95], soma: [10, 10, 14], vinheta: 0.2, grao: 8, graoTamanho: 2 },
  contraluz: { brilho: 0.6, saturacao: 0.9, mult: [0.8, 0.95, 1.3], soma: [-14, -4, 14], halo: 0.6, vinheta: 0.6, grao: 6 },
  digital2000: { escala: 0.5, nitidez: true, saturacao: 0.9, mult: [0.92, 0.95, 0.98], soma: [12, 12, 14], franja: 1, grao: 4 },
  anime: { mediana: 7, niveis: 16, saturacao: 0.82, mult: [0.92, 0.92, 0.86], soma: [14, 12, 12], grao: 3, graoTamanho: 2 },
  glow: { brilho: 0.85, saturacao: 1.3, halo: 0.9, vinheta: 0.3 },
  "sem-saturacao": { escala: 0.6, saturacao: 0, mult: [0.86, 0.78, 0.62], soma: [34, 28, 20], vinheta: 0.4, grao: 6, graoTamanho: 2 },
};

/** Estéticas com filtro (todas menos "Sem estética"). */
export const ESTETICAS_COM_FILTRO = ["fita95", "sol-velho", ...Object.keys(RECEITAS)];

export function temFiltro(estetica: string) {
  return ESTETICAS_COM_FILTRO.includes(estetica);
}

/** Ruído com média 128 (overlay neutro), determinístico com `seed`. */
function ruido(w: number, h: number, sigma: number, seed = Math.floor(Math.random() * 2 ** 31)) {
  let s = (seed >>> 0) || 1;
  const r = () => ((s ^= s << 13), (s ^= s >>> 17), (s ^= s << 5), (s >>> 0) / 4294967296);
  const out = Buffer.alloc(w * h);
  for (let i = 0; i < out.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(128 + (r() + r() + r() + r() - 2) * 1.732 * sigma)));
  return out;
}

export async function aplicarReceita(input: Buffer, rc: ReceitaFiltro, opcoes?: { seed?: number }): Promise<Buffer> {
  const meta = await sharp(input).rotate().metadata();
  const w = Math.min(meta.width ?? 1024, 1080);
  const h = Math.round(((meta.height ?? 1024) * w) / (meta.width ?? 1024));

  let img = await sharp(input).rotate().removeAlpha().resize(w, h, { fit: "fill" }).toBuffer();
  if (rc.escala) {
    const p = await sharp(img).resize(Math.round(w * rc.escala), Math.round(h * rc.escala), { fit: "fill" }).toBuffer();
    img = await sharp(p).resize(w, h, { fit: "fill", kernel: "cubic" }).toBuffer();
  }

  let s = sharp(img);
  if (rc.mediana) s = s.median(rc.mediana);
  if (rc.desfoque) s = s.blur(rc.desfoque);
  if (rc.saturacao !== undefined || rc.brilho !== undefined) s = s.modulate({ saturation: rc.saturacao ?? 1, brightness: rc.brilho ?? 1 });
  if (rc.mult || rc.soma) s = s.linear(rc.mult ?? [1, 1, 1], rc.soma ?? [0, 0, 0]);
  if (rc.nitidez) s = s.sharpen();
  img = await s.toBuffer();

  // Franja de cor, linhas e posterização: por pixel.
  if (rc.franja || rc.linhas || rc.niveis) {
    const { data } = await sharp(img).raw().toBuffer({ resolveWithObject: true });
    const out = Buffer.alloc(data.length);
    const f = rc.franja ?? 0;
    const passo = rc.niveis ? 255 / (rc.niveis - 1) : 0;
    for (let y = 0; y < h; y++) {
      const linha = rc.linhas && y % 3 === 0 ? 1 - rc.linhas : 1;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 3;
        const rgb = [data[(y * w + Math.max(0, x - f)) * 3], data[i + 1], data[(y * w + Math.min(w - 1, x + f)) * 3 + 2]];
        for (let c = 0; c < 3; c++) {
          let v = rgb[c] * linha;
          if (passo) v = Math.round(v / passo) * passo;
          out[i + c] = Math.max(0, Math.min(255, Math.round(v)));
        }
      }
    }
    img = await sharp(out, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();
  }

  const camadas: OverlayOptions[] = [];
  if (rc.halo) {
    // Só o que é claro vira brilho difuso, somado com "screen".
    const halo = await sharp(img)
      .linear(1.6 * rc.halo, -255 * 0.8 * rc.halo)
      .blur(Math.max(3, w / 60))
      .toBuffer();
    camadas.push({ input: halo, blend: "screen" });
  }
  if (rc.vinheta) {
    const a = rc.vinheta.toFixed(2);
    const svg = `<svg width="${w}" height="${h}"><defs><radialGradient id="v" cx="50%" cy="50%" r="72%"><stop offset="55%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity="${a}"/></radialGradient></defs><rect width="100%" height="100%" fill="url(#v)"/></svg>`;
    camadas.push({ input: Buffer.from(svg), blend: "over" });
  }
  if (rc.grao) {
    const t = rc.graoTamanho ?? 1;
    const gw = Math.round(w / t), gh = Math.round(h / t);
    const grao = await sharp(ruido(gw, gh, rc.grao, opcoes?.seed), { raw: { width: gw, height: gh, channels: 1 } }).resize(w, h).png().toBuffer();
    camadas.push({ input: grao, blend: "overlay" });
  }
  // Cada camada sobre o resultado da anterior.
  for (const c of camadas) img = await sharp(img).composite([c]).toBuffer();

  return sharp(img).jpeg({ quality: 90 }).toBuffer();
}

/** Aplica o filtro da estética. Lança erro se a estética não tiver filtro. */
export async function aplicarFiltroEstetica(input: Buffer, estetica: string, opcoes?: { seed?: number }): Promise<Buffer> {
  if (estetica === "fita95") return vhsImage(input, opcoes);
  if (estetica === "sol-velho") return vintageImage(input, opcoes);
  const rc = RECEITAS[estetica];
  if (!rc) throw new Error(`Estética sem filtro: ${estetica}`);
  return aplicarReceita(input, rc, opcoes);
}
