"use client";

import { useEffect, useRef, useState } from "react";
import { Download, Film, Loader2, Wand2, X } from "lucide-react";
import { toast } from "sonner";
import { ESTETICAS, capaCatalogo } from "@/modules/estudio/estudio.catalog";
import { api } from "../api";
import { Referencias } from "../Referencias";
import { Seletor, type Opcao } from "../Seletor";
import { Button } from "../ui/button";
import { cn } from "../ui/cn";

// Toda estética do catálogo tem filtro, menos "Sem estética".
const OPCOES: Opcao[] = ESTETICAS.filter((e) => !e.somenteEdicao).map((e) => ({
  id: e.id,
  nome: e.nome,
  desc: e.desc,
  cor: e.cor,
  capa: capaCatalogo("est", e.id),
}));

const TIPOS_VIDEO = ["video/mp4", "video/quicktime", "video/webm"];
const MAX_VIDEO = 100 * 1024 * 1024;

type Resultado = { tipo: "imagem" | "video"; url: string };

/** Filtros aplicados com código: levam imagem ou vídeo ao visual da miniatura da estética. */
export function Filtros() {
  const [modo, setModo] = useState<"imagem" | "video">("imagem");
  const [imagem, setImagem] = useState<string[]>([]);
  const [video, setVideo] = useState<File | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [aplicando, setAplicando] = useState(false);
  const [filtro, setFiltro] = useState("fita95");
  const escolhido = OPCOES.find((o) => o.id === filtro)!;

  // Libera o vídeo da memória ao trocar ou sair.
  useEffect(() => () => {
    if (resultado?.tipo === "video") URL.revokeObjectURL(resultado.url);
  }, [resultado]);

  const pronto = modo === "imagem" ? imagem.length > 0 : !!video;

  async function aplicar() {
    setAplicando(true);
    try {
      if (modo === "imagem") {
        const r = await api<{ imagem: string }>("filtro", { body: { filtro, imagem: imagem[0] } });
        setResultado({ tipo: "imagem", url: r.imagem });
      } else {
        const form = new FormData();
        form.append("arquivo", video!);
        form.append("filtro", filtro);
        const res = await fetch("/api/estudio/filtro/video", { method: "POST", body: form });
        if (!res.ok) {
          const dados = await res.json().catch(() => ({}));
          throw new Error((dados as { error?: string }).error || `Erro ${res.status}`);
        }
        setResultado({ tipo: "video", url: URL.createObjectURL(await res.blob()) });
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setAplicando(false);
    }
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_1fr]">
      <div className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">Filtros</h2>
          <p className="text-muted-foreground">
            Envie a imagem ou o vídeo gerado no Nano Banana (ou em outra ferramenta) e baixe com o visual da estética. Não
            usa IA nem créditos. Em 3D, Anime e Pintura o filtro muda só cor e textura: ele não redesenha a imagem.
          </p>
        </div>
        <div className="flex gap-2" role="group" aria-label="Tipo de arquivo">
          {(["imagem", "video"] as const).map((m) => (
            <Button
              key={m}
              size="sm"
              variant={modo === m ? "default" : "outline"}
              aria-pressed={modo === m}
              onClick={() => {
                setModo(m);
                setResultado(null);
              }}
            >
              {m === "imagem" ? "Imagem" : "Vídeo"}
            </Button>
          ))}
        </div>
        <Seletor
          rotulo="Estética"
          opcoes={OPCOES}
          valor={[filtro]}
          aoMudar={(v) => {
            setFiltro(v[0]);
            setResultado(null);
          }}
        />
        {modo === "imagem" ? (
          <Referencias
            valor={imagem}
            aoMudar={(v) => {
              setImagem(v);
              setResultado(null);
            }}
            max={1}
            rotulo="Imagem"
          />
        ) : (
          <EntradaVideo
            valor={video}
            aoMudar={(v) => {
              setVideo(v);
              setResultado(null);
            }}
          />
        )}
        <Button className="w-full" disabled={!pronto || aplicando} onClick={aplicar}>
          {aplicando ? <Loader2 className="animate-spin" /> : <Wand2 />} Aplicar filtro {escolhido.nome}
        </Button>
        {aplicando && modo === "video" && (
          <p className="text-muted-foreground" role="status">
            Processando o vídeo. Leva alguns segundos por segundo de vídeo.
          </p>
        )}
      </div>
      <div className="flex flex-col items-center gap-3">
        {resultado ? (
          <>
            {resultado.tipo === "imagem" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={resultado.url} alt={`Imagem com filtro ${escolhido.nome}`} className="max-h-[75dvh] rounded-lg object-contain" />
            ) : (
              <video src={resultado.url} controls playsInline className="max-h-[75dvh] rounded-lg" aria-label={`Vídeo com filtro ${escolhido.nome}`} />
            )}
            <Button
              variant="outline"
              size="sm"
              nativeButton={false}
              render={<a href={resultado.url} download={`filtro-${filtro}.${resultado.tipo === "imagem" ? "jpg" : "mp4"}`} />}
            >
              <Download /> Baixar
            </Button>
          </>
        ) : (
          <p className="mt-10 text-muted-foreground">
            {pronto ? `Clique em Aplicar filtro ${escolhido.nome}.` : modo === "imagem" ? "Nenhuma imagem ainda." : "Nenhum vídeo ainda."}
          </p>
        )}
      </div>
    </div>
  );
}

/** Área de arrastar/clicar para um vídeo (MP4, MOV ou WebM, até 100 MB; o filtro processa até 60 s). */
function EntradaVideo({ valor, aoMudar }: { valor: File | null; aoMudar: (v: File | null) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [arrastando, setArrastando] = useState(false);

  function escolher(arquivo?: File | null) {
    if (!arquivo) return;
    if (!TIPOS_VIDEO.includes(arquivo.type)) return toast.error("Use MP4, MOV ou WebM.");
    if (arquivo.size > MAX_VIDEO) return toast.error("O vídeo passa de 100 MB.");
    aoMudar(arquivo);
  }

  if (valor)
    return (
      <div className="flex items-center gap-3 rounded-lg border p-3">
        <Film className="size-5 shrink-0 text-muted-foreground" />
        <span className="min-w-0 flex-1 truncate">{valor.name}</span>
        <span className="text-muted-foreground">{(valor.size / 1024 / 1024).toFixed(1)} MB</span>
        <Button variant="ghost" size="icon" aria-label="Remover vídeo" onClick={() => aoMudar(null)}>
          <X />
        </Button>
      </div>
    );

  return (
    <button
      type="button"
      onClick={() => input.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setArrastando(true);
      }}
      onDragLeave={() => setArrastando(false)}
      onDrop={(e) => {
        e.preventDefault();
        setArrastando(false);
        escolher(e.dataTransfer.files[0]);
      }}
      className={cn(
        "flex w-full flex-col items-center gap-1 rounded-lg border-2 border-dashed p-6 text-center transition-colors",
        arrastando ? "border-primary bg-primary/10" : "hover:bg-muted/50"
      )}
    >
      <Film className="size-6 text-muted-foreground" />
      <span className="font-medium">Arraste o vídeo ou clique</span>
      <span className="text-xs text-muted-foreground">MP4, MOV ou WebM · até 100 MB · processa até 60 s</span>
      <input
        ref={input}
        type="file"
        accept={TIPOS_VIDEO.join(",")}
        className="hidden"
        onChange={(e) => {
          escolher(e.target.files?.[0]);
          e.target.value = "";
        }}
      />
    </button>
  );
}
