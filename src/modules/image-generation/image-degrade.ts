import sharp from "sharp";

export type DegradeLevel = "light" | "medium" | "heavy" | "extreme";

interface DegradeSettings {
  /** Fração da largura original mantida antes de reampliar. */
  scale: number;
  /** Desvio padrão do ruído (0-255). */
  noise: number;
  blur: number;
  jpegQuality: number;
  saturation: number;
  contrast: number;
}

const SETTINGS: Record<DegradeLevel, DegradeSettings> = {
  light: { scale: 0.6, noise: 10, blur: 0.4, jpegQuality: 55, saturation: 1.05, contrast: 0.97 },
  medium: { scale: 0.45, noise: 18, blur: 0.6, jpegQuality: 38, saturation: 1.1, contrast: 0.94 },
  heavy: { scale: 0.38, noise: 23, blur: 0.7, jpegQuality: 30, saturation: 1.12, contrast: 0.92 },
  // Alvo: frame mole de celular repostado (detalhe borrado, cor natural), não pixel gigante nem cor saturada.
  extreme: { scale: 0.4, noise: 26, blur: 1.2, jpegQuality: 22, saturation: 0.95, contrast: 0.9 },
};

/** Ruído gaussiano aproximado (soma de uniformes), determinístico quando `seed` é informado. */
function noiseBuffer(width: number, height: number, sigma: number, seed?: number): Buffer {
  let state = ((seed ?? Math.floor(Math.random() * 2 ** 31)) >>> 0) || 1;
  const rand = () => {
    state ^= state << 13;
    state >>>= 0;
    state ^= state >>> 17;
    state ^= state << 5;
    state >>>= 0;
    return state / 4294967296;
  };
  const out = Buffer.alloc(width * height);
  for (let i = 0; i < out.length; i++) {
    const g = (rand() + rand() + rand() + rand() - 2) * Math.sqrt(3) * sigma;
    out[i] = Math.max(0, Math.min(255, Math.round(128 + g)));
  }
  return out;
}

/**
 * Simula filmagem amadora de baixa resolução: reduz, desfoca, recomprime, reamplia e soma grão.
 * Mantém as dimensões originais.
 */
export async function degradeImage(
  input: Buffer,
  level: DegradeLevel = "medium",
  options?: { seed?: number }
): Promise<Buffer> {
  const cfg = SETTINGS[level];
  const meta = await sharp(input).metadata();
  const width = meta.width ?? 1024;
  const height = meta.height ?? 1024;
  const smallW = Math.max(64, Math.round(width * cfg.scale));
  const smallH = Math.max(64, Math.round(height * cfg.scale));

  // 1. Reduz, desfoca e recomprime em JPEG pesado (blocos de compressão)
  const small = await sharp(input)
    .resize(smallW, smallH, { fit: "fill" })
    .removeAlpha()
    .blur(cfg.blur)
    .modulate({ saturation: cfg.saturation })
    .linear(cfg.contrast, 128 * (1 - cfg.contrast))
    .jpeg({ quality: cfg.jpegQuality, chromaSubsampling: "4:2:0" })
    .toBuffer();

  // 2. Reamplia com interpolação simples (pixels grandes e macios)
  const upscaled = await sharp(small).resize(width, height, { fit: "fill", kernel: "cubic" }).toBuffer();

  // 3. Soma o grão (luminância) na resolução final
  const grain = await sharp(noiseBuffer(width, height, cfg.noise, options?.seed), {
    raw: { width, height, channels: 1 },
  })
    .png()
    .toBuffer();

  return sharp(upscaled)
    .composite([{ input: grain, blend: "overlay" }])
    .jpeg({ quality: Math.min(90, cfg.jpegQuality + 30) })
    .toBuffer();
}

/**
 * Quadro de fita de camcorder caseira (alvo: miniatura VHS do Estúdio). Reduz para ~400px, desloca o vermelho
 * para a direita e o azul para a esquerda (franja vermelha/ciano), dessatura puxando para bege/marrom,
 * levanta o preto, estoura as luzes altas, soma linhas horizontais e ruído, e reamplia mole.
 * Saída limitada a 1080px de largura.
 */
export async function vhsImage(input: Buffer, options?: { seed?: number }): Promise<Buffer> {
  const meta = await sharp(input).rotate().metadata();
  const outW = Math.min(meta.width ?? 1024, 1080);
  const outH = Math.round(((meta.height ?? 1024) * outW) / (meta.width ?? 1024));
  const w = 400;
  const h = Math.max(64, Math.round((outH * w) / outW));

  const { data } = await sharp(input)
    .rotate()
    .resize(w, h, { fit: "fill" })
    .removeAlpha()
    .blur(0.5)
    .modulate({ saturation: 0.8 })
    .raw()
    .toBuffer({ resolveWithObject: true });

  const ruido = noiseBuffer(w, h, 4, options?.seed);
  const out = Buffer.alloc(w * h * 3);
  const px = (x: number, y: number, c: number) => data[(y * w + Math.max(0, Math.min(w - 1, x))) * 3 + c];
  for (let y = 0; y < h; y++) {
    const linha = y % 3 === 0 ? 0.975 : 1; // linhas horizontais leves
    for (let x = 0; x < w; x++) {
      const n = ruido[y * w + x] - 128;
      const rgb = [px(x - 1, y, 0) * 1.04, px(x, y, 1), px(x + 1, y, 2) * 0.9]; // franja + tom quente
      for (let c = 0; c < 3; c++) {
        let v = 12 + rgb[c] * 0.92; // preto levemente leitoso
        if (v > 200) v += (v - 200) * 0.7; // luzes altas estouram
        out[(y * w + x) * 3 + c] = Math.max(0, Math.min(255, Math.round(v * linha + n)));
      }
    }
  }

  const pequeno = await sharp(out, { raw: { width: w, height: h, channels: 3 } }).jpeg({ quality: 45 }).toBuffer();
  return sharp(pequeno).resize(outW, outH, { fit: "fill", kernel: "cubic" }).blur(0.8).jpeg({ quality: 82 }).toBuffer();
}

/**
 * Cópia de foto colorida antiga (alvo: miniatura Vintage do Estúdio). Resolução normal, mas macia, dessaturada,
 * com contraste baixo, preto levantado para cinza-marrom, claros cremosos e grão fino de papel.
 * Saída limitada a 1080px de largura.
 */
export async function vintageImage(input: Buffer, options?: { seed?: number }): Promise<Buffer> {
  const meta = await sharp(input).rotate().metadata();
  const w = Math.min(meta.width ?? 1024, 1080);
  const h = Math.round(((meta.height ?? 1024) * w) / (meta.width ?? 1024));

  // Macia: reduz pela metade e reamplia.
  const macia = await sharp(input)
    .rotate()
    .resize(Math.round(w * 0.55), Math.round(h * 0.55), { fit: "fill" })
    .removeAlpha()
    .resize(w, h, { fit: "fill", kernel: "cubic" })
    .blur(0.6)
    .modulate({ saturation: 0.72 })
    // Contraste baixo; preto vira cinza-marrom e o branco fica creme (azul mais baixo nos claros).
    .linear([0.82, 0.82, 0.78], [34, 30, 30])
    .toBuffer();

  // Grão em meia resolução, reampliado: fica com cara de papel, não de ruído digital.
  const gw = Math.round(w / 2), gh = Math.round(h / 2);
  const grao = await sharp(noiseBuffer(gw, gh, 7, options?.seed), { raw: { width: gw, height: gh, channels: 1 } })
    .resize(w, h)
    .png()
    .toBuffer();

  return sharp(macia).composite([{ input: grao, blend: "overlay" }]).jpeg({ quality: 85 }).toBuffer();
}

/** Nível sugerido por estilo de captura (null = não degradar). */
export function degradeLevelForStyle(captureStyle?: string | null): DegradeLevel | null {
  switch (captureStyle) {
    case "lowres_grain_extreme":
    case "cctv_lowbit":
      return "extreme";
    case "lowres_grain":
      return "heavy";
    case "amateur_phone":
    case "selfie_flash":
    case "found_footage":
    case "security_cam":
      return "medium";
    default:
      return null;
  }
}
