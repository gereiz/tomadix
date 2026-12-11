"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Loader2, Plus, Trash2, Upload, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { api, type EsteticaSalva, type Rascunho } from "../api";
import { Referencias } from "../Referencias";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";

type Analise = { nome: string; descricao: string } & Record<string, unknown>;
// Campos que entram no prompt (o resto do JSON importado é ignorado pelo servidor).
const CAMPOS = ["estilo", "realismo", "paleta", "luz", "texturas", "camera", "clima", "prompt_base", "prompt_negativo"] as const;

export function Esteticas({ aoUsar }: { aoUsar: (r: Rascunho) => void }) {
  const [lista, setLista] = useState<EsteticaSalva[] | null>(null);
  const [aberto, setAberto] = useState(false);
  const [imagens, setImagens] = useState<string[]>([]);
  const [analise, setAnalise] = useState<Analise | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const arquivo = useRef<HTMLInputElement>(null);

  const carregar = () => api<EsteticaSalva[]>("esteticas").then(setLista).catch((e) => toast.error(e.message));
  useEffect(() => {
    carregar();
  }, []);

  async function analisar() {
    setOcupado(true);
    try {
      setAnalise(await api<Analise>("esteticas/analisar", { body: { imagens } }));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function salvar(dados: { nome: string; descricao?: string; dados: Record<string, unknown>; capa?: string }) {
    setOcupado(true);
    try {
      await api("esteticas", { body: dados });
      toast.success("Estética salva. Ela aparece no seletor de Estética em Criar.");
      setAberto(false);
      setImagens([]);
      setAnalise(null);
      carregar();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setOcupado(false);
    }
  }

  async function importar(f: File | undefined) {
    if (!f) return;
    try {
      const json = JSON.parse(await f.text()) as Record<string, unknown>;
      const fonte = (json.dados as Record<string, unknown>) || json;
      const dados = Object.fromEntries(CAMPOS.filter((c) => fonte[c] !== undefined).map((c) => [c, fonte[c]]));
      await salvar({ nome: String(json.nome || f.name.replace(/\.json$/i, "")).slice(0, 80), descricao: String(json.descricao || "").slice(0, 400), dados });
    } catch {
      toast.error("Arquivo inválido. Use um JSON exportado por esta tela.");
    }
  }

  function exportar(e: EsteticaSalva) {
    const blob = new Blob([JSON.stringify({ versao: 1, nome: e.nome, descricao: e.descricao, dados: e.dados }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${e.nome.replace(/[^\w-]+/g, "-").toLowerCase()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function apagar(id: string) {
    if (!confirm("Apagar esta estética?")) return;
    try {
      await api(`esteticas?id=${id}`, { method: "DELETE" });
      carregar();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-lg font-semibold">Minhas estéticas</h2>
        <Button variant="outline" onClick={() => arquivo.current?.click()}>
          <Upload /> Importar JSON
        </Button>
        <Button onClick={() => setAberto(true)}>
          <Plus /> Criar a partir de imagens
        </Button>
        <input ref={arquivo} type="file" accept="application/json,.json" hidden onChange={(e) => { importar(e.target.files?.[0]); e.target.value = ""; }} />
      </div>

      {lista === null ? (
        <Loader2 className="animate-spin text-muted-foreground" />
      ) : !lista.length ? (
        <p className="text-sm text-muted-foreground">Envie de 1 a 5 imagens com o “jeito” que você quer repetir. A IA descreve o estilo e você usa em qualquer cena.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4">
          {lista.map((e) => (
            <article key={e.id} className="overflow-hidden rounded-lg border bg-card">
              {e.capaUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={e.capaUrl} alt="" className="h-32 w-full object-cover" />
              ) : (
                <div className="h-32 bg-gradient-to-br from-muted to-background" />
              )}
              <div className="space-y-2 p-3">
                <h3 className="font-medium">{e.nome}</h3>
                <p className="line-clamp-2 text-xs text-muted-foreground">{e.descricao}</p>
                <div className="flex gap-1">
                  <Button size="sm" onClick={() => aoUsar({ estetica: `minha:${e.id}` })}><Wand2 /> Usar</Button>
                  <Button size="icon-sm" variant="outline" aria-label="Exportar JSON" title="Exportar JSON" onClick={() => exportar(e)}><Download /></Button>
                  <Button size="icon-sm" variant="destructive" aria-label="Apagar" title="Apagar" onClick={() => apagar(e.id)}><Trash2 /></Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-xl max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Nova estética a partir de imagens</DialogTitle>
          </DialogHeader>
          {!analise ? (
            <div className="space-y-4">
              <Referencias valor={imagens} aoMudar={setImagens} rotulo="Imagens com o estilo desejado" />
              <Button className="w-full" disabled={!imagens.length || ocupado} onClick={analisar}>
                {ocupado ? <Loader2 className="animate-spin" /> : <Wand2 />} {ocupado ? "Lendo o estilo..." : "Analisar estilo"}
              </Button>
            </div>
          ) : (
            <div className="space-y-3">
              <Input value={analise.nome} maxLength={80} aria-label="Nome" onChange={(e) => setAnalise({ ...analise, nome: e.target.value })} />
              <Textarea value={analise.descricao} maxLength={400} aria-label="Descrição" rows={2} onChange={(e) => setAnalise({ ...analise, descricao: e.target.value })} />
              <label className="block text-xs text-muted-foreground" htmlFor="prompt-base">Trecho de prompt (o que vai para a IA)</label>
              <Textarea id="prompt-base" value={String(analise.prompt_base || "")} maxLength={2000} rows={4} onChange={(e) => setAnalise({ ...analise, prompt_base: e.target.value })} />
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => setAnalise(null)}>Voltar</Button>
                <Button
                  className="flex-1"
                  disabled={ocupado || !analise.nome.trim()}
                  onClick={() => {
                    const { nome, descricao, ...resto } = analise;
                    salvar({ nome, descricao, capa: imagens[0], dados: Object.fromEntries(CAMPOS.filter((c) => resto[c] !== undefined).map((c) => [c, resto[c]])) });
                  }}
                >
                  Salvar estética
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
