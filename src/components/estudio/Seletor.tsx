"use client";

import { useState } from "react";
import { Check, ChevronRight } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "./ui/dialog";
import { cn } from "./ui/cn";

export type Opcao = { id: string; nome: string; desc: string; cor?: string; capa?: string | null };

/** Caixa que mostra a escolha atual e abre uma grade para trocar. */
export function Seletor({
  rotulo,
  opcoes,
  valor,
  aoMudar,
  multiplo,
  max,
}: {
  rotulo: string;
  opcoes: Opcao[];
  valor: string[];
  aoMudar: (ids: string[]) => void;
  multiplo?: boolean;
  max?: number;
}) {
  const [aberto, setAberto] = useState(false);
  const escolhidos = opcoes.filter((o) => valor.includes(o.id));

  function alternar(id: string) {
    if (!multiplo) {
      aoMudar([id]);
      setAberto(false);
      return;
    }
    if (valor.includes(id)) aoMudar(valor.filter((v) => v !== id));
    else if (!max || valor.length < max) aoMudar([...valor, id]);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="flex w-full items-center gap-3 rounded-lg border bg-card px-3 py-2 text-left transition hover:border-primary/50"
      >
        <span className="flex-1 min-w-0">
          <span className="block text-[11px] uppercase tracking-wide text-muted-foreground">{rotulo}</span>
          <span className="block truncate text-sm">
            {escolhidos.length ? escolhidos.map((e) => e.nome).join(", ") : "Nenhuma"}
          </span>
        </span>
        <ChevronRight className="size-4 text-muted-foreground" />
      </button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-3xl max-h-[85dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {rotulo}
              {multiplo && max ? <span className="ml-2 text-xs text-muted-foreground">até {max}</span> : null}
            </DialogTitle>
          </DialogHeader>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {opcoes.map((o) => {
              const ativo = valor.includes(o.id);
              return (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => alternar(o.id)}
                  aria-pressed={ativo}
                  className={cn(
                    "group relative flex flex-col overflow-hidden rounded-lg border text-left transition",
                    ativo ? "border-primary ring-2 ring-primary/40" : "hover:border-primary/40"
                  )}
                >
                  {(o.cor || o.capa) && (
                    <span
                      className={cn("block w-full bg-muted bg-cover bg-center", o.capa ? "aspect-[3/4]" : "h-20")}
                      style={o.capa ? { backgroundImage: `url(${o.capa})` } : { background: o.cor }}
                    />
                  )}
                  <span className="p-2">
                    <span className="block text-sm font-medium">{o.nome}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-muted-foreground">{o.desc}</span>
                  </span>
                  {ativo && (
                    <span className="absolute right-1.5 top-1.5 rounded-full bg-primary p-0.5 text-primary-foreground">
                      <Check className="size-3" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
