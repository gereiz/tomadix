"use client";

import { useCallback, useEffect, useState } from "react";
import { Download, Globe, Loader2, Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, type ImagemGaleria, type Rascunho } from "../api";
import { Button } from "../ui/button";

export function Galeria({ aoUsar }: { aoUsar: (r: Rascunho) => void }) {
  const [itens, setItens] = useState<ImagemGaleria[]>([]);
  const [proximo, setProximo] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  const carregar = useCallback(async (cursor?: string) => {
    setCarregando(true);
    try {
      const r = await api<{ itens: ImagemGaleria[]; proximo: string | null }>(`galeria${cursor ? `?cursor=${cursor}` : ""}`);
      setItens((a) => (cursor ? [...a, ...r.itens] : r.itens));
      setProximo(r.proximo);
      setErro("");
    } catch (e) {
      setErro((e as Error).message);
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    carregar();
  }, [carregar]);

  async function apagar(id: string) {
    if (!confirm("Apagar esta imagem? Não dá para desfazer.")) return;
    try {
      await api(`galeria?id=${id}`, { method: "DELETE" });
      setItens((a) => a.filter((i) => i.id !== id));
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function publicar(img: ImagemGaleria) {
    try {
      await api("inspiracoes", { body: { imageId: img.id, publicar: !img.publicada } });
      setItens((a) => a.map((i) => (i.id === img.id ? { ...i, publicada: !i.publicada } : i)));
      toast.success(img.publicada ? "Removida das Inspirações." : "Publicada nas Inspirações, sem o seu nome.");
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  if (erro) return <p className="p-6 text-sm text-destructive">{erro}</p>;
  if (!carregando && !itens.length) return <p className="p-6 text-sm text-muted-foreground">Nenhuma imagem ainda. Gere a primeira em Criar.</p>;

  return (
    <div className="space-y-4">
      <div className="columns-2 gap-3 md:columns-3 xl:columns-4">
        {itens.map((img) => {
          const cena = typeof img.metadata?.cena === "string" ? img.metadata.cena : img.prompt;
          return (
            <figure key={img.id} className="group relative mb-3 break-inside-avoid overflow-hidden rounded-lg border bg-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.imageUrl} alt={cena} loading="lazy" className="w-full" />
              <figcaption className="line-clamp-2 p-2 text-xs text-muted-foreground">{cena}</figcaption>
              <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                <Button size="icon-sm" variant="secondary" aria-label="Editar" title="Editar" onClick={() => aoUsar({ referencias: [img.imageUrl], estetica: "edicao" })}>
                  <Pencil />
                </Button>
                <Button size="icon-sm" variant={img.publicada ? "default" : "secondary"} aria-label={img.publicada ? "Tirar das Inspirações" : "Publicar nas Inspirações"} title={img.publicada ? "Tirar das Inspirações" : "Publicar nas Inspirações"} onClick={() => publicar(img)}>
                  <Globe />
                </Button>
                <Button size="icon-sm" variant="secondary" aria-label="Baixar" title="Baixar" nativeButton={false} render={<a href={img.imageUrl} download />}>
                  <Download />
                </Button>
                <Button size="icon-sm" variant="destructive" aria-label="Apagar" title="Apagar" onClick={() => apagar(img.id)}>
                  <Trash2 />
                </Button>
              </div>
            </figure>
          );
        })}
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
