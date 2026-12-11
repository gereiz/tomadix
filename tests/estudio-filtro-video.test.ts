import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { ESTETICAS } from "@/modules/estudio/estudio.catalog";
import { RECEITAS_VIDEO, aplicarFiltroVideo, crfDaReceita, lerVideo, montarFiltroVideo } from "@/modules/estudio/estudio.video";

const temFfmpeg = !spawnSync(process.env.FFMPEG_PATH || "ffmpeg", ["-version"]).error;

describe("filtro de vídeo", () => {
  it("toda estética com filtro de imagem também tem receita de vídeo", () => {
    for (const e of ESTETICAS.filter((x) => !x.somenteEdicao)) expect(RECEITAS_VIDEO[e.id], e.id).toBeDefined();
  });

  it("monta o grafo do ffmpeg com as etapas da receita", () => {
    const g = montarFiltroVideo({ escala: 0.5, franja: 3, linhas: 0.1, halo: 0.5, vinheta: 0.4, grao: 5 }, 720, 1280);
    expect(g).toMatch(/^\[0:v\]scale=720:1280/);
    expect(g).toContain("scale=360:640:flags=area");
    expect(g).toContain("rgbashift=rh=3:bh=-3");
    expect(g).toContain("drawgrid");
    expect(g).toContain("blend=all_mode=screen");
    expect(g).toMatch(/format=yuv420p\[v\]$/);
    expect(crfDaReceita({ jpeg: 55 })).toBe(32);
  });

  it.skipIf(!temFfmpeg)("processa um vídeo de verdade e mantém o áudio", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "filtro-video-"));
    const ent = path.join(dir, "e.mp4");
    spawnSync(process.env.FFMPEG_PATH || "ffmpeg", ["-y", "-f", "lavfi", "-i", "testsrc=size=640x360:rate=24:duration=1", "-f", "lavfi", "-i", "sine=duration=1", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", ent]);
    const saida = await aplicarFiltroVideo(readFileSync(ent), "fita95");
    const sai = path.join(dir, "s.mp4");
    writeFileSync(sai, saida);
    const info = await lerVideo(sai);
    expect([info.w, info.h]).toEqual([640, 360]);
    expect(info.temAudio).toBe(true);
  }, 60000);
});
