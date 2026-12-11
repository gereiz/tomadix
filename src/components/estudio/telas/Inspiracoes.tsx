"use client";

import { useCallback, useEffect, useState } from "react";
import { Loader2, Wand2 } from "lucide-react";
import { ESTETICAS } from "@/modules/estudio/estudio.catalog";
import { api, type Rascunho } from "../api";
import { Button } from "../ui/button";

type Item = { id: string; imageUrl: string; cena: string; estetica: string | null; formato: string | null };

export function Inspiracoes({ aoUsar }: { aoUsar: (r: Rascunho) => void }) {
  const [itens, setItens] = useState<Item[]>([]);
  const [proximo, setProximo] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async (cursor?: string) => {
    setCarregando(true);
    try {
      const r = await api<{ itens: Item[]; proximo: string | null }>(`inspiracoes${cursor ? `?cursor=${cursor}` : ""}`);
      setItens((a) => (cursor ? [...a, ...r.itens] : r.itens));
      setProximo(r.proximo);
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  if (erro) return <p className="p-6 text-sm text-destructive">{erro}</p>;
  if (!carregando && !itens.length)
    return <p className="p-6 text-sm text-muted-foreground">Ainda não há inspirações. Publique uma imagem pela Galeria (ícone de globo).</p>;

  return (
    <div className="space-y-4">
      <div className="columns-2 gap-3 md:columns-3 xl:columns-5">
        {itens.map((i) => (
          <figure key={i.id} className="group relative mb-3 break-inside-avoid overflow-hidden rounded-lg border bg-card">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={i.imageUrl} alt={i.cena || "Inspiração"} loading="lazy" className="w-full" />
            <figcaption className="p-2 text-xs">
              {i.estetica && <span className="mr-1 text-primary">{ESTETICAS.find((e) => e.id === i.estetica)?.nome}</span>}
              <span className="line-clamp-2 text-muted-foreground">{i.cena}</span>
            </figcaption>
            <Button
              size="sm"
              className="absolute right-2 top-2 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100"
              onClick={() => aoUsar({ cena: i.cena, estetica: i.estetica || undefined })}
            >
              <Wand2 /> Usar ideia
            </Button>
          </figure>
        ))}
      </div>
      {carregando && <Loader2 className="mx-auto animate-spin text-muted-foreground" />}
      {proximo && !carregando && (
        <div className="text-center">
          <Button variant="outline" onClick={() => carregar(proximo)}>Carregar mais</Button>
        </div>
      )}
    </div>
  );
}
