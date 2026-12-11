"use client";

import { useEffect, useState } from "react";
import { Bookmark, BookmarkCheck, ExternalLink, Loader2, Trash2, Wand2 } from "lucide-react";
import { toast } from "sonner";
import { api, type Ideia, type Rascunho } from "../api";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";

const CATEGORIAS: Record<string, string> = {
  brasil: "Brasil",
  mundo: "Mundo",
  tecnologia: "Tecnologia",
  memes: "Memes",
  insolito: "Insólito",
  cultura: "Cultura",
  calendario: "Calendário",
};
type Salva = { id: string; ideia: Ideia };

export function Ideias({ aoUsar }: { aoUsar: (r: Rascunho) => void }) {
  const [lote, setLote] = useState<{ semana: string; ideias: Ideia[]; semBusca?: boolean } | null>(null);
  const [salvas, setSalvas] = useState<Salva[]>([]);
  const [filtro, setFiltro] = useState("todas");
  const [erro, setErro] = useState("");

  useEffect(() => {
    api<{ semana: string; ideias: Ideia[]; semBusca?: boolean }>("ideias").then(setLote).catch((e) => setErro(e.message));
    api<Salva[]>("ideias/salvas").then(setSalvas).catch(() => {});
  }, []);

  async function alternarSalva(ideia: Ideia) {
    const ja = salvas.find((s) => s.ideia.id === ideia.id);
    try {
      if (ja) {
        await api(`ideias/salvas?id=${ja.id}`, { method: "DELETE" });
        setSalvas((a) => a.filter((s) => s.id !== ja.id));
      } else {
        const nova = await api<Salva>("ideias/salvas", { body: { ideia } });
        setSalvas((a) => [nova, ...a]);
      }
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  const lista = filtro === "salvas" ? salvas.map((s) => s.ideia) : (lote?.ideias || []).filter((i) => filtro === "todas" || i.categoria === filtro);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-1.5">
        <h2 className="mr-3 text-lg font-semibold">Ideias da semana {lote && <span className="text-xs font-normal text-muted-foreground">{lote.semana}</span>}</h2>
        {["todas", ...Object.keys(CATEGORIAS), "salvas"].map((c) => (
          <Button key={c} size="sm" variant={filtro === c ? "default" : "outline"} onClick={() => setFiltro(c)} aria-pressed={filtro === c}>
            {c === "todas" ? "Todas" : c === "salvas" ? `Salvas (${salvas.length})` : CATEGORIAS[c]}
          </Button>
        ))}
      </div>

      {lote?.semBusca && filtro !== "salvas" && (
        <p className="rounded-md border border-primary/30 bg-primary/5 px-3 py-2 text-xs text-muted-foreground">
          A chave do Gemini não tem acesso à busca no Google agora, então estas ideias vêm do conhecimento da IA, sem notícias desta semana. Amanhã o Estúdio tenta a busca de novo.
        </p>
      )}
      {erro && filtro !== "salvas" ? (
        <p className="text-sm text-destructive">{erro}</p>
      ) : !lote && filtro !== "salvas" ? (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="animate-spin" /> Buscando o que está em alta (na primeira vez da semana leva até 2 minutos)...
        </p>
      ) : !lista.length ? (
        <p className="text-sm text-muted-foreground">Nada aqui ainda.</p>
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {lista.map((i) => {
            const salva = salvas.some((s) => s.ideia.id === i.id);
            return (
              <article key={i.id} className="flex flex-col gap-2 rounded-lg border bg-card p-4">
                <div className="flex items-start gap-2">
                  <div className="flex-1">
                    <span className="text-[11px] uppercase tracking-wide text-primary">{CATEGORIAS[i.categoria] || i.categoria}</span>
                    <h3 className="font-medium leading-snug">{i.titulo}</h3>
                  </div>
                  <Button size="icon-sm" variant="ghost" aria-label={salva ? "Tirar das salvas" : "Salvar ideia"} onClick={() => alternarSalva(i)}>
                    {salva ? <BookmarkCheck className="text-primary" /> : <Bookmark />}
                  </Button>
                </div>
                <p className="text-sm italic">“{i.gancho}”</p>
                {i.resumo && <p className="text-xs text-muted-foreground">{i.resumo}</p>}
                <ol className="space-y-1.5">
                  {i.cenas.map((c, n) => (
                    <li key={n} className="group flex items-start gap-2 rounded-md p-1.5 text-sm hover:bg-muted">
                      <span className="mt-0.5 text-xs text-muted-foreground">{n + 1}</span>
                      <span className="flex-1">
                        <span className="font-medium">{c.titulo}.</span> <span className="text-muted-foreground">{c.acao}</span>
                      </span>
                      <Button size="xs" variant="secondary" className={cn("opacity-0 group-hover:opacity-100 focus-visible:opacity-100")} onClick={() => aoUsar({ cena: c.prompt })}>
                        <Wand2 /> Criar
                      </Button>
                    </li>
                  ))}
                </ol>
                {!!i.fontes?.length && (
                  <div className="flex flex-wrap gap-2 text-xs">
                    {i.fontes.filter((f) => /^https?:\/\//.test(f)).map((f) => (
                      <a key={f} href={f} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-muted-foreground hover:text-primary">
                        <ExternalLink className="size-3" /> {f.replace(/^https?:\/\/(www\.)?/, "").split("/")[0]}
                      </a>
                    ))}
                  </div>
                )}
                {filtro === "salvas" && (
                  <Button size="sm" variant="destructive" className="self-start" onClick={() => alternarSalva(i)}><Trash2 /> Remover</Button>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
