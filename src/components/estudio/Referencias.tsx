"use client";

import { useEffect, useRef, useState } from "react";
import { ImagePlus, X } from "lucide-react";
import { toast } from "sonner";
import { lerImagem } from "./api";
import { cn } from "./ui/cn";

const TIPOS = ["image/png", "image/jpeg", "image/webp"];

/** Imagens anexadas (data URL ou /generated-images/...): arrastar e soltar, clicar ou colar (Ctrl+V). */
export function Referencias({ valor, aoMudar, max = 5, rotulo = "Imagens de referência", colar = true }: {
  valor: string[];
  aoMudar: (v: string[]) => void;
  max?: number;
  rotulo?: string;
  /** Aceita Ctrl+V na página. Desligue quando houver outra área de imagens na mesma tela. */
  colar?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [arrastando, setArrastando] = useState(false);
  // O listener de colar é registrado uma vez; as refs guardam valor e callback atuais.
  const atual = useRef({ valor, aoMudar, max });
  atual.current = { valor, aoMudar, max };

  async function adicionar(arquivos: File[]) {
    const { valor: v, aoMudar: mudar, max: m } = atual.current;
    const imagens = arquivos.filter((a) => TIPOS.includes(a.type));
    if (!imagens.length) return void toast.error("Use PNG, JPG ou WEBP.");
    const livres = m - v.length;
    const aviso = `Máximo de ${m} imagem${m > 1 ? "ns" : ""}.`;
    if (livres <= 0) return void toast.warning(aviso);
    if (imagens.length > livres) toast.warning(aviso);
    try {
      const lidas = await Promise.all(imagens.slice(0, livres).map((a) => lerImagem(a)));
      mudar([...atual.current.valor, ...lidas]);
    } catch (e) {
      toast.error((e as Error).message);
    }
  }
  const adicionarRef = useRef(adicionar);
  adicionarRef.current = adicionar;

  useEffect(() => {
    if (!colar) return;
    function aoColar(e: ClipboardEvent) {
      const arquivos = Array.from(e.clipboardData?.files || []).filter((f) => TIPOS.includes(f.type));
      if (!arquivos.length) return;
      e.preventDefault();
      adicionarRef.current(arquivos);
    }
    window.addEventListener("paste", aoColar);
    return () => window.removeEventListener("paste", aoColar);
  }, [colar]);

  const cheio = valor.length >= max;

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-[11px] uppercase tracking-wide text-muted-foreground">
        <span>{rotulo}</span>
        <span>{valor.length}/{max}</span>
      </div>
      <div
        onDragOver={(e) => {
          if (cheio) return;
          e.preventDefault();
          setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={(e) => {
          e.preventDefault();
          setArrastando(false);
          if (e.dataTransfer.files?.length) adicionar(Array.from(e.dataTransfer.files));
        }}
        className={cn(
          "rounded-lg border-2 border-dashed p-2 transition",
          arrastando ? "border-primary bg-primary/10" : "border-border hover:border-primary/50"
        )}
      >
        {valor.length > 0 && (
          <div className={cn("flex flex-wrap gap-2", !cheio && "mb-2")}>
            {valor.map((src, i) => (
              <div key={i} className="relative size-16 overflow-hidden rounded-md border">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt={`Referência ${i + 1}`} className="size-full object-cover" />
                <button
                  type="button"
                  aria-label={`Remover referência ${i + 1}`}
                  onClick={() => aoMudar(valor.filter((_, j) => j !== i))}
                  className="absolute right-0.5 top-0.5 rounded-full bg-black/80 p-0.5 text-white"
                >
                  <X className="size-3" />
                </button>
              </div>
            ))}
          </div>
        )}
        {!cheio && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            className={cn(
              "flex w-full flex-col items-center justify-center gap-1 rounded-md text-center text-muted-foreground transition hover:text-primary",
              valor.length ? "py-1.5" : "py-5"
            )}
          >
            <ImagePlus className={valor.length ? "size-4" : "size-6"} />
            <span className="text-xs font-medium text-foreground">
              {valor.length ? "Adicionar mais imagens" : "Arraste imagens, clique ou cole (Ctrl+V)"}
            </span>
            {!valor.length && <span className="text-[11px]">PNG, JPG ou WEBP · até {max}</span>}
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept={TIPOS.join(",")}
        multiple
        hidden
        onChange={(e) => {
          adicionar(Array.from(e.target.files || []));
          e.target.value = "";
        }}
      />
    </div>
  );
}
