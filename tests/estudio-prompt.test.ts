import { describe, expect, it } from "vitest";
import { montarPromptEstudio } from "@/modules/estudio/estudio.prompt";

// Função pura: não toca no banco.
describe("montarPromptEstudio", () => {
  it("junta cena, personagem, referências, estranheza, câmera e estética", () => {
    const { prompt, negativo } = montarPromptEstudio({
      cena: "um gari dança na chuva",
      estetica: "cinema",
      angulo: "baixo",
      estranhezas: [{ id: "gigante", alvo: "o gari" }],
      formato: "9:16",
      qtdReferencias: 2,
      personagem: { nome: "Zé", qtdFotos: 3 },
    });
    expect(prompt).toContain("Scene: um gari dança na chuva");
    expect(prompt).toContain('Main character "Zé"');
    expect(prompt).toContain("first 3 reference image(s)");
    expect(prompt).toContain("2 following reference image(s)");
    expect(prompt).toContain("o gari — is a giant");
    expect(prompt).toContain("low-angle");
    expect(prompt).toContain("anamorphic");
    expect(prompt).toContain("Aspect ratio 9:16");
    expect(negativo).toContain("amateur look, phone camera");
  });

  it("estética pessoal vira trecho de Look", () => {
    const { prompt, negativo } = montarPromptEstudio({
      cena: "x",
      estetica: { nome: "Minha", dados: { estilo: "grainy 35mm", luz: ["dusk"], paleta: ["amber", "teal"], prompt_negativo: "neon" } },
      formato: "1:1",
      qtdReferencias: 0,
    });
    expect(prompt).toContain("Visual style (highest priority, the whole image must look like this): grainy 35mm, color palette: amber, teal, lighting: dusk.");
    expect(negativo).toContain("neon");
  });

  it("opções vazias não deixam linhas soltas", () => {
    const { prompt } = montarPromptEstudio({ cena: "x", estetica: "nao-existe", angulo: "auto", formato: "16:9", qtdReferencias: 0 });
    expect(prompt).not.toMatch(/Camera:|Look:|Absurd|Main character|reference/);
  });

  it("modo edição exige imagem e só pede a mudança", () => {
    expect(() => montarPromptEstudio({ cena: "tire o chapéu", estetica: "edicao", formato: "1:1", qtdReferencias: 0 })).toThrow(/imagem anexada/);
    const { prompt } = montarPromptEstudio({ cena: "tire o chapéu", estetica: "edicao", formato: "1:1", qtdReferencias: 1 });
    expect(prompt).toContain("Requested change: tire o chapéu");
    expect(prompt).not.toContain("Look:");
  });

  it("estética de foto antiga abre o prompt e barra o acabamento moderno", () => {
    const { prompt, negativo, estilo } = montarPromptEstudio({ cena: "um padre na igreja", estetica: "sol-velho", formato: "9:16", qtdReferencias: 0 });
    expect(prompt.startsWith(`Visual style (highest priority, the whole image must look like this): ${estilo}`)).toBe(true);
    expect(negativo).toContain("sharp 4k");
    expect(negativo).toContain("photo border");
    expect(prompt).toContain("fills the entire frame edge to edge");
    expect(prompt).not.toContain("Avoid:");
  });

  it("cena vazia dá erro", () => {
    expect(() => montarPromptEstudio({ cena: "  ", estetica: "noir", formato: "1:1", qtdReferencias: 0 })).toThrow(/Descreva/);
  });
});
