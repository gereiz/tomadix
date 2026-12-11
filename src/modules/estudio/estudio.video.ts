import { spawn } from "node:child_process";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { RECEITAS, type ReceitaFiltro } from "./estudio.filtros";

/** Duração máxima processada (o resto do vídeo é cortado). */
export const VIDEO_MAX_SEGUNDOS = 60;
export const VIDEO_MAX_BYTES = 100 * 1024 * 1024;

/**
 * Receitas em vídeo. VHS e Vintage têm filtros próprios em imagem (image-degrade); aqui viram receitas equivalentes.
 * As demais são as mesmas da imagem.
 */
export const RECEITAS_VIDEO: Record<string, ReceitaFiltro> = {
  fita95: { escala: 0.37, desfoque: 0.8, saturacao: 0.8, mult: [0.96, 0.92, 0.83], soma: [12, 12, 12], franja: 3, linhas: 0.06, grao: 5, jpeg: 70 },
  "sol-velho": { escala: 0.55, desfoque: 0.6, saturacao: 0.72, mult: [0.82, 0.82, 0.78], soma: [34, 30, 30], grao: 7, graoTamanho: 2, jpeg: 85 },
  ...RECEITAS,
};

const par = (n: number) => Math.max(2, Math.round(n / 2) * 2);
const num = (n: number) => Number(n.toFixed(4));

/**
 * Monta o filter_complex do ffmpeg para uma receita, na saída W×H (pares).
 * Mesma ordem do filtro de imagem: maciez → mediana/desfoque → saturação → tom por canal → nitidez
 * → posterização, franja e linhas → halo → vinheta → grão.
 */
export function montarFiltroVideo(rc: ReceitaFiltro, W: number, H: number): string {
  const f: string[] = [`scale=${W}:${H}:flags=bicubic`];
  if (rc.escala) f.push(`scale=${par(W * rc.escala)}:${par(H * rc.escala)}:flags=area`, `scale=${W}:${H}:flags=bicubic`);
  if (rc.mediana) f.push(`median=radius=${Math.max(1, Math.round(rc.mediana / 2))}`);
  if (rc.desfoque) f.push(`gblur=sigma=${num(rc.desfoque)}`);
  if (rc.saturacao !== undefined) f.push(`eq=saturation=${num(rc.saturacao)}`);
  const b = rc.brilho ?? 1;
  const m = rc.mult ?? [1, 1, 1];
  const s = rc.soma ?? [0, 0, 0];
  if (b !== 1 || rc.mult || rc.soma) {
    const canal = (i: number) => `'clip(val*${num(m[i] * b)}+${num(s[i])},0,255)'`;
    f.push(`lutrgb=r=${canal(0)}:g=${canal(1)}:b=${canal(2)}`);
  }
  if (rc.nitidez) f.push("unsharp=5:5:0.8");
  if (rc.niveis) {
    const p = num(255 / (rc.niveis - 1));
    const q = `'clip(floor(val/${p}+0.5)*${p},0,255)'`;
    f.push(`lutrgb=r=${q}:g=${q}:b=${q}`);
  }
  if (rc.franja) f.push(`rgbashift=rh=${rc.franja}:bh=${-rc.franja}`);
  if (rc.linhas) f.push(`drawgrid=w=iw:h=3:t=1:c=black@${num(rc.linhas)}`);

  let grafo = `[0:v]${f.join(",")}`;
  if (rc.halo) {
    // Só o que é claro vira brilho difuso, somado em "screen".
    const k = num(1.6 * rc.halo), c = num(255 * 0.8 * rc.halo);
    grafo += `,format=gbrp,split[base][h];[h]lutrgb=r='clip(val*${k}-${c},0,255)':g='clip(val*${k}-${c},0,255)':b='clip(val*${k}-${c},0,255)',gblur=sigma=${num(Math.max(3, W / 60))}[hb];[base][hb]blend=all_mode=screen`;
  }
  const fim: string[] = [];
  if (rc.vinheta) fim.push(`vignette=angle=${num((Math.PI / 5) * (0.6 + rc.vinheta))}`);
  // Grão de filme: só luminância; ruído digital: também na cor. Muda a cada quadro (t).
  if (rc.grao) fim.push(rc.graoTamanho === 2 ? `noise=c0s=${Math.round(rc.grao * 2)}:c0f=t+u` : `noise=alls=${Math.round(rc.grao * 2)}:allf=t+u`);
  fim.push("format=yuv420p");
  return `${grafo},${fim.join(",")}[v]`;
}

/** Qualidade JPEG da receita → CRF do H.264 (88 → ~19, 55 → ~32). */
export function crfDaReceita(rc: ReceitaFiltro) {
  return Math.round(18 + (90 - (rc.jpeg ?? 88)) * 0.4);
}

const FFMPEG = () => process.env.FFMPEG_PATH || "ffmpeg";

function rodar(args: string[]): Promise<{ codigo: number; erro: string }> {
  return new Promise((ok, falha) => {
    const p = spawn(FFMPEG(), args, { windowsHide: true });
    let erro = "";
    p.stderr.on("data", (d) => {
      erro = (erro + d).slice(-20000);
    });
    p.on("error", (e) => falha(new Error(`ffmpeg indisponível no servidor (${(e as NodeJS.ErrnoException).code || e.message}).`)));
    p.on("close", (codigo) => ok({ codigo: codigo ?? 1, erro }));
  });
}

/** Lê largura, altura (já considerando rotação) e duração pelo próprio ffmpeg. */
export async function lerVideo(arquivo: string) {
  const { erro } = await rodar(["-hide_banner", "-i", arquivo]);
  const v = erro.match(/Video:.*?(\d{2,5})x(\d{2,5})/);
  if (!v) throw new Error("O arquivo não tem vídeo legível.");
  let [w, h] = [Number(v[1]), Number(v[2])];
  if (/rotation of -?90/.test(erro)) [w, h] = [h, w];
  const d = erro.match(/Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/);
  const duracao = d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : 0;
  return { w, h, duracao, temAudio: /Audio:/.test(erro) };
}

/** Aplica o filtro da estética num vídeo. Devolve MP4 (H.264 + AAC), até 1080 px de largura e 60 s. */
export async function aplicarFiltroVideo(entrada: Buffer, estetica: string): Promise<Buffer> {
  const rc = RECEITAS_VIDEO[estetica];
  if (!rc) throw new Error(`Estética sem filtro: ${estetica}`);
  const dir = await mkdtemp(path.join(tmpdir(), "estudio-video-"));
  try {
    const ent = path.join(dir, "entrada");
    const sai = path.join(dir, "saida.mp4");
    await writeFile(ent, entrada);
    const info = await lerVideo(ent);
    const W = par(Math.min(info.w, 1080));
    const H = par((info.h * W) / info.w);
    const args = [
      "-hide_banner", "-y", "-i", ent, "-t", String(VIDEO_MAX_SEGUNDOS),
      "-filter_complex", montarFiltroVideo(rc, W, H), "-map", "[v]",
      ...(info.temAudio ? ["-map", "0:a:0?", "-c:a", "aac", "-b:a", "128k"] : []),
      "-c:v", "libx264", "-preset", "veryfast", "-crf", String(crfDaReceita(rc)),
      "-movflags", "+faststart", sai,
    ];
    const r = await rodar(args);
    if (r.codigo !== 0) {
      console.error("[estudio] ffmpeg falhou:", r.erro.slice(-2000));
      throw new Error("Não foi possível processar esse vídeo.");
    }
    return await readFile(sai);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
