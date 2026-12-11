"use client";

import { useState } from "react";
import { Compass, Film, Images, Lightbulb, Palette, Sparkles, UserRound } from "lucide-react";
import { Toaster } from "sonner";
import type { Rascunho } from "./api";
import { Criar } from "./telas/Criar";
import { Galeria } from "./telas/Galeria";
import { Inspiracoes } from "./telas/Inspiracoes";
import { Esteticas } from "./telas/Esteticas";
import { Personagens } from "./telas/Personagens";
import { Ideias } from "./telas/Ideias";
import { Filtros } from "./telas/Filtros";
import { cn } from "./ui/cn";

const TELAS = [
  { id: "criar", nome: "Criar", icone: Sparkles },
  { id: "galeria", nome: "Galeria", icone: Images },
  { id: "inspiracoes", nome: "Inspirações", icone: Compass },
  { id: "ideias", nome: "Ideias", icone: Lightbulb },
  { id: "esteticas", nome: "Estéticas", icone: Palette },
  { id: "personagens", nome: "Personagens", icone: UserRound },
  { id: "filtros", nome: "Filtros", icone: Film },
] as const;
type Tela = (typeof TELAS)[number]["id"];

export function EstudioApp() {
  const [tela, setTela] = useState<Tela>("criar");
  const [rascunho, setRascunho] = useState<Rascunho>({});
  // Muda a key da tela Criar para ela reabrir já preenchida.
  const [versao, setVersao] = useState(0);

  function usar(r: Rascunho) {
    setRascunho(r);
    setVersao((v) => v + 1);
    setTela("criar");
  }

  return (
    <div className="estudio flex min-h-[calc(100dvh-4rem)] text-sm">
      <nav aria-label="Estúdio" className="flex w-16 shrink-0 flex-col items-center gap-1 border-r py-3 md:w-20">
        {TELAS.map(({ id, nome, icone: Icone }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTela(id)}
            aria-current={tela === id ? "page" : undefined}
            className={cn(
              "flex w-14 flex-col items-center gap-1 rounded-lg py-2 text-[10px] transition md:w-16",
              tela === id ? "bg-primary/15 text-primary" : "text-muted-foreground hover:bg-muted hover:text-foreground"
            )}
          >
            <Icone className="size-5" />
            {nome}
          </button>
        ))}
      </nav>
      <main className="min-w-0 flex-1 p-4">
        {tela === "criar" && <Criar key={versao} rascunho={rascunho} aoGerar={() => {}} />}
        {tela === "galeria" && <Galeria aoUsar={usar} />}
        {tela === "inspiracoes" && <Inspiracoes aoUsar={usar} />}
        {tela === "ideias" && <Ideias aoUsar={usar} />}
        {tela === "esteticas" && <Esteticas aoUsar={usar} />}
        {tela === "personagens" && <Personagens />}
        {tela === "filtros" && <Filtros />}
      </main>
      <Toaster theme="dark" position="bottom-right" richColors />
    </div>
  );
}
