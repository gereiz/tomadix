"use client";

import { useEffect, useState } from "react";
import { Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api, type Personagem } from "../api";
import { Referencias } from "../Referencias";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "../ui/dialog";

export function Personagens() {
  const [lista, setLista] = useState<Personagem[] | null>(null);
  const [aberto, setAberto] = useState(false);
  const [nome, setNome] = useState("");
  const [descricao, setDescricao] = useState("");
  const [fotos, setFotos] = useState<string[]>([]);
  const [salvando, setSalvando] = useState(false);

  const carregar = () => api<Personagem[]>("personagens").then(setLista).catch((e) => toast.error(e.message));
  useEffect(() => {
    carregar();
  }, []);

  async function salvar() {
    setSalvando(true);
    try {
      await api("personagens", { body: { nome, descricao, fotos } });
      toast.success("Personagem criado. Escolha-o em Criar para manter o mesmo rosto.");
      setAberto(false);
      setNome("");
      setDescricao("");
      setFotos([]);
      carregar();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSalvando(false);
    }
  }

  async function apagar(id: string) {
    if (!confirm("Apagar este personagem e as fotos dele?")) return;
    try {
      await api(`personagens?id=${id}`, { method: "DELETE" });
      carregar();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center">
        <h2 className="mr-auto text-lg font-semibold">Personagens</h2>
        <Button onClick={() => setAberto(true)}><Plus /> Novo personagem</Button>
      </div>
      {lista === null ? (
        <Loader2 className="animate-spin text-muted-foreground" />
      ) : !lista.length ? (
        <p className="text-sm text-muted-foreground">Cadastre alguém com 1 a 5 fotos do rosto. Ao gerar, a IA mantém a mesma pessoa em cenas diferentes.</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
          {lista.map((p) => (
            <article key={p.id} className="overflow-hidden rounded-lg border bg-card">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={p.referencias[0]} alt={p.nome} className="aspect-square w-full object-cover" />
              <div className="flex items-center gap-2 p-2">
                <span className="flex-1 truncate text-sm font-medium">{p.nome}</span>
                <Button size="icon-sm" variant="destructive" aria-label={`Apagar ${p.nome}`} onClick={() => apagar(p.id)}><Trash2 /></Button>
              </div>
            </article>
          ))}
        </div>
      )}
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Novo personagem</DialogTitle>
          </DialogHeader>
          <Input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome" maxLength={60} aria-label="Nome" />
          <Textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} placeholder="Detalhes fixos (opcional): roupa, idade, jeito" maxLength={400} rows={2} aria-label="Descrição" />
          <Referencias valor={fotos} aoMudar={setFotos} rotulo="Fotos do rosto" />
          <Button disabled={salvando || !nome.trim() || !fotos.length} onClick={salvar}>
            {salvando && <Loader2 className="animate-spin" />} Salvar
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
