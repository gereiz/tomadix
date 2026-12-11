import { describe, expect, it } from "vitest";
import sharp from "sharp";
import { vhsImage, vintageImage } from "@/modules/image-generation/image-degrade";
import { ESTETICAS } from "@/modules/estudio/estudio.catalog";
import { aplicarFiltroEstetica, temFiltro } from "@/modules/estudio/estudio.filtros";

// Sem banco: só sharp.
describe("vhsImage", () => {
  it("mantém a proporção, limita a 1080px e tira detalhe fino", async () => {
    // Tabuleiro de 2px: detalhe fino que o filtro deve apagar.
    const w = 1600, h = 2000;
    const px = Buffer.alloc(w * h * 3);
    for (let i = 0; i < w * h; i++) px.fill(((i % w) >> 1) % 2 ? 255 : 0, i * 3, i * 3 + 3);
    const entrada = await sharp(px, { raw: { width: w, height: h, channels: 3 } }).png().toBuffer();

    const saida = await vhsImage(entrada, { seed: 1 });
    const meta = await sharp(saida).metadata();
    expect(meta.format).toBe("jpeg");
    expect(meta.width).toBe(1080);
    expect(meta.height).toBe(1350);

    const { channels } = await sharp(saida).stats();
    expect(channels[1].stdev).toBeLessThan(40); // o tabuleiro (desvio ~127) virou uma mancha
  });

  it("vintage levanta o preto e baixa o branco", async () => {
    const preto = await sharp({ create: { width: 400, height: 300, channels: 3, background: "#000" } }).png().toBuffer();
    const branco = await sharp({ create: { width: 400, height: 300, channels: 3, background: "#fff" } }).png().toBuffer();
    const p = await sharp(await vintageImage(preto, { seed: 1 })).stats();
    const b = await sharp(await vintageImage(branco, { seed: 1 })).stats();
    expect(p.channels[0].mean).toBeGreaterThan(20); // preto vira cinza-marrom
    expect(b.channels[2].mean).toBeLessThan(b.channels[0].mean); // branco fica creme (menos azul)
  });

  it("toda estética do catálogo tem filtro, menos Sem estética", () => {
    for (const e of ESTETICAS) expect(temFiltro(e.id), e.id).toBe(!e.somenteEdicao);
  });

  it("aplica cada receita sem erro e mantém a proporção", async () => {
    const foto = await sharp({ create: { width: 600, height: 800, channels: 3, background: "#8a6a4a" } }).jpeg().toBuffer();
    for (const e of ESTETICAS.filter((x) => !x.somenteEdicao)) {
      const meta = await sharp(await aplicarFiltroEstetica(foto, e.id, { seed: 1 })).metadata();
      expect([meta.width, meta.height], e.id).toEqual([600, 800]);
    }
  }, 60000);
});
