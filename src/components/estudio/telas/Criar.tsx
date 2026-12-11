"use client";

import { useEffect, useMemo, useState } from "react";
import { Copy, Download, FileText, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import {
  ANGULOS,
  ESTETICAS,
  ESTRANHEZAS,
  capaCatalogo,
  FORMATOS,
  type Formato,
} from "@/modules/estudio/estudio.catalog";
import {
  api,
  type EsteticaSalva,
  type Personagem,
  type Rascunho,
} from "../api";
import { Seletor, type Opcao } from "../Seletor";
import { Referencias } from "../Referencias";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import { cn } from "../ui/cn";

type Gerada = { id: string; imageUrl: string; creditCost: number };
type Modelo = {
  id: string;
  nome: string;
  maxRefs: number;
  creditos: number | null;
};

export function Criar({
  rascunho,
  aoGerar,
}: {
  rascunho: Rascunho;
  aoGerar: () => void;
}) {
  const [cena, setCena] = useState(rascunho.cena || "");
  const [referencias, setReferencias] = useState<string[]>(
    rascunho.referencias || [],
  );
  const [estetica, setEstetica] = useState(
    rascunho.estetica || (rascunho.referencias?.length ? "edicao" : "celular"),
  );
  const [angulo, setAngulo] = useState("auto");
  const [estranhezas, setEstranhezas] = useState<
    { id: string; alvo: string }[]
  >([]);
  const [formato, setFormato] = useState<Formato>("9:16");
  const [modelo, setModelo] = useState("");
  const [modelos, setModelos] = useState<Modelo[]>([]);
  // null = carregando; false = geração de imagem desligada no admin.
  const [imagemAtiva, setImagemAtiva] = useState<boolean | null>(null);
  const [personagemId, setPersonagemId] = useState<string>("");
  const [minhas, setMinhas] = useState<EsteticaSalva[]>([]);
  const [personagens, setPersonagens] = useState<Personagem[]>([]);
  const [gerando, setGerando] = useState(false);
  const [escrevendoPrompt, setEscrevendoPrompt] = useState(false);
  const [resultado, setResultado] = useState<Gerada | null>(null);
  const [prompt, setPrompt] = useState<{
    prompt: string;
    negativo: string;
    referencias: string[];
    /** Formato image_prompt do Tomadix. */
    json: Record<string, unknown>;
    estiloImagem: string | null;
  } | null>(null);

  useEffect(() => {
    api<EsteticaSalva[]>("esteticas")
      .then(setMinhas)
      .catch(() => {});
    api<Personagem[]>("personagens")
      .then(setPersonagens)
      .catch(() => {});
    api<{ imagemAtiva: boolean; padrao: string; modelos: Modelo[] }>("modelos")
      .then((r) => {
        setImagemAtiva(r.imagemAtiva);
        setModelos(r.modelos);
        // Com imagem anexada (ex.: Editar), prefere um modelo que aceite referência.
        const precisaRef = (rascunho.referencias?.length || 0) > 0;
        const atual = r.modelos.find((m) => m.id === r.padrao);
        setModelo(
          precisaRef && !atual?.maxRefs
            ? r.modelos.find((m) => m.maxRefs)?.id || r.padrao
            : r.padrao,
        );
      })
      .catch((e) => toast.error(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const modeloAtual = modelos.find((m) => m.id === modelo);
  const maxImagens = modeloAtual?.maxRefs ?? 5;
  const totalImagens = referencias.length + (personagemId ? 1 : 0);

  const opcoesEstetica: Opcao[] = useMemo(
    () => [
      ...minhas.map((m) => ({
        id: `minha:${m.id}`,
        nome: m.nome,
        desc: m.descricao || "Minha estética",
        capa: m.capaUrl,
        cor: "linear-gradient(135deg,#444,#111)",
      })),
      ...ESTETICAS.map((e) => ({
        id: e.id,
        nome: e.nome,
        desc: e.desc,
        cor: e.cor,
        capa: capaCatalogo("est", e.id),
      })),
    ],
    [minhas],
  );

  async function gerar() {
    if (!cena.trim()) return toast.error("Descreva a cena.");
    if (totalImagens > maxImagens)
      return toast.error(
        maxImagens
          ? `${modeloAtual?.nome} aceita só ${maxImagens} imagem (personagem conta como uma).`
          : `${modeloAtual?.nome} não aceita imagem de referência.`,
      );
    if (estetica === "edicao" && !referencias.length)
      return toast.error("“Sem estética” precisa de uma imagem anexada.");
    setGerando(true);
    try {
      const r = await api<{
        imagem: Gerada;
        creditos: { deducted: number; newBalance: number };
      }>("gerar", {
        body: {
          cena,
          referencias,
          estetica,
          angulo,
          estranhezas,
          formato,
          modelo,
          personagemId: personagemId || null,
        },
      });
      setResultado(r.imagem);
      setPrompt(null);
      toast.success(
        `Imagem pronta. ${r.creditos.deducted} créditos usados, saldo ${r.creditos.newBalance}.`,
      );
      aoGerar();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGerando(false);
    }
  }

  // Só monta o texto: não usa IA nem créditos, serve para copiar em outra ferramenta.
  async function gerarSoPrompt() {
    if (!cena.trim()) return toast.error("Descreva a cena.");
    if (estetica === "edicao" && !referencias.length)
      return toast.error("“Sem estética” precisa de uma imagem anexada.");
    setGerando(true);
    setEscrevendoPrompt(true);
    try {
      setPrompt(
        await api<{ prompt: string; negativo: string; referencias: string[]; json: Record<string, unknown>; estiloImagem: string | null }>("prompt", {
          body: {
            cena,
            referencias,
            estetica,
            angulo,
            estranhezas,
            formato,
            personagemId: personagemId || null,
          },
        }),
      );
      setResultado(null);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setGerando(false);
      setEscrevendoPrompt(false);
    }
  }

  function copiar(texto: string) {
    navigator.clipboard.writeText(texto).then(
      () => toast.success("Copiado."),
      () => toast.error("Não foi possível copiar."),
    );
  }

  const proporcao =
    formato === "9:16"
      ? "aspect-[9/16]"
      : formato === "16:9"
        ? "aspect-video"
        : "aspect-square";

  return (
    <div className="grid h-full gap-4 lg:grid-cols-[400px_1fr]">
      <section className="flex flex-col gap-4 overflow-y-auto rounded-xl border bg-card p-4">
        <div>
          <label
            htmlFor="cena"
            className="mb-1.5 block text-[11px] uppercase tracking-wide text-muted-foreground"
          >
            Cena
          </label>
          <Textarea
            id="cena"
            value={cena}
            onChange={(e) => setCena(e.target.value)}
            placeholder="Ex.: um pedreiro faz uma apresentação de slides para pombos numa praça"
            rows={4}
            maxLength={10000}
          />
        </div>

        <Referencias
          valor={referencias}
          aoMudar={setReferencias}
          max={Math.max(1, maxImagens - (personagemId ? 1 : 0))}
        />
        {modeloAtual && totalImagens > maxImagens && (
          <p className="-mt-2 text-xs text-destructive">
            {maxImagens
              ? `O modelo escolhido aceita só ${maxImagens} imagem (o personagem conta como uma).`
              : "O modelo escolhido não aceita imagem de referência."}
          </p>
        )}

        {personagens.length > 0 && (
          <Seletor
            rotulo="Personagem"
            opcoes={[
              { id: "", nome: "Nenhum", desc: "Sem personagem fixo" },
              ...personagens.map((p) => ({
                id: p.id,
                nome: p.nome,
                desc: p.descricao || `${p.referencias.length} foto(s)`,
                capa: p.referencias[0],
              })),
            ]}
            valor={[personagemId]}
            aoMudar={(v) => setPersonagemId(v[0] || "")}
          />
        )}

        <Seletor
          rotulo="Estética"
          opcoes={opcoesEstetica}
          valor={[estetica]}
          aoMudar={(v) => setEstetica(v[0])}
        />
        <Seletor
          rotulo="Câmera"
          opcoes={ANGULOS.map((a) => ({ ...a, capa: a.trecho ? capaCatalogo("cam", a.id) : null, cor: "linear-gradient(135deg,#444,#111)" }))}
          valor={[angulo]}
          aoMudar={(v) => setAngulo(v[0])}
        />
        <Seletor
          rotulo="Estranheza"
          opcoes={ESTRANHEZAS.map((s) => ({ ...s, capa: capaCatalogo("odd", s.id) }))}
          valor={estranhezas.map((s) => s.id)}
          multiplo
          max={3}
          aoMudar={(ids) =>
            setEstranhezas(
              ids.map(
                (id) =>
                  estranhezas.find((s) => s.id === id) || { id, alvo: "" },
              ),
            )
          }
        />
        {estranhezas.map((s) => {
          const item = ESTRANHEZAS.find((x) => x.id === s.id)!;
          return (
            <div key={s.id}>
              <label
                htmlFor={`alvo-${s.id}`}
                className="mb-1 block text-xs text-muted-foreground"
              >
                {item.pergunta}
              </label>
              <Input
                id={`alvo-${s.id}`}
                value={s.alvo}
                placeholder={item.exemplo}
                maxLength={200}
                onChange={(e) =>
                  setEstranhezas(
                    estranhezas.map((x) =>
                      x.id === s.id ? { ...x, alvo: e.target.value } : x,
                    ),
                  )
                }
              />
            </div>
          );
        })}

        <div className="grid grid-cols-2 gap-3">
          <div>
            <span className="mb-1.5 block text-[11px] uppercase tracking-wide text-muted-foreground">
              Formato
            </span>
            <div className="flex gap-1">
              {FORMATOS.map((f) => (
                <Button
                  key={f}
                  size="sm"
                  variant={formato === f ? "default" : "outline"}
                  onClick={() => setFormato(f)}
                  aria-pressed={formato === f}
                >
                  {f}
                </Button>
              ))}
            </div>
          </div>
          {imagemAtiva !== false && (
            <div>
              <label
                htmlFor="modelo"
                className="mb-1.5 block text-[11px] uppercase tracking-wide text-muted-foreground"
              >
                Modelo
              </label>
              <select
                id="modelo"
                value={modelo}
                onChange={(e) => setModelo(e.target.value)}
                className="h-7 w-full rounded-md border bg-background px-2 text-sm"
              >
                {!modelos.length && <option value="">Carregando...</option>}
                {modelos.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.nome}
                    {m.maxRefs ? "" : " (sem referência)"}
                    {m.creditos ? ` · ${m.creditos} cr` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>

        <div className="mt-auto flex gap-2">
          {imagemAtiva && (
            <Button
              size="lg"
              className="h-11 flex-1 text-base"
              onClick={gerar}
              disabled={gerando || !modelo}
            >
              {gerando && !escrevendoPrompt ? (
                <Loader2 className="animate-spin" />
              ) : (
                <Sparkles />
              )}
              {gerando && !escrevendoPrompt ? "Gerando..." : "Gerar imagem"}
            </Button>
          )}
          <Button
            size="lg"
            className="h-11 flex-1 text-base"
            onClick={gerarSoPrompt}
            disabled={gerando || imagemAtiva === null}
          >
            {escrevendoPrompt ? (
              <Loader2 className="animate-spin" />
            ) : (
              <FileText />
            )}
            {escrevendoPrompt ? "Escrevendo..." : "Gerar prompt"}
          </Button>
        </div>
      </section>

      <section className="flex min-h-[60dvh] items-center justify-center rounded-xl border bg-card/50 p-4">
        {gerando ? (
          <div
            className={cn(
              "flex w-full max-w-md animate-pulse items-center justify-center rounded-lg bg-muted text-sm text-muted-foreground",
              proporcao,
            )}
          >
            {escrevendoPrompt ? "Escrevendo o prompt..." : "Montando a cena..."}
          </div>
        ) : prompt ? (
          <div className="flex w-full max-w-2xl flex-col gap-4 self-start">
            {[
              { titulo: "Prompt", texto: prompt.prompt },
              { titulo: "Prompt negativo", texto: prompt.negativo },
              { titulo: "Prompt em JSON", texto: JSON.stringify(prompt.json, null, 2) },
            ]
              .filter((b) => b.texto)
              .map((b) => (
                <div key={b.titulo} className="flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                      {b.titulo}
                    </span>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => copiar(b.texto)}
                    >
                      <Copy /> Copiar
                    </Button>
                  </div>
                  <pre className="max-h-[50dvh] overflow-auto whitespace-pre-wrap rounded-lg border bg-muted/40 p-3 text-sm">
                    {b.texto}
                  </pre>
                </div>
              ))}
            {prompt.estiloImagem && (
              <div className="flex items-center gap-3 rounded-lg border bg-muted/40 p-3">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={prompt.estiloImagem} alt="Exemplo da estética" className="h-20 w-15 rounded object-cover" />
                <div className="flex flex-1 flex-col gap-1.5">
                  <span className="text-sm">Anexe esta imagem como referência de estilo na outra ferramenta: o texto sozinho não segura o visual.</span>
                  <Button variant="outline" size="sm" className="self-start" nativeButton={false} render={<a href={prompt.estiloImagem} download />}>
                    <Download /> Baixar imagem de estilo
                  </Button>
                </div>
              </div>
            )}
            {prompt.referencias.length > 0 && (
              <div className="flex flex-col gap-1.5">
                <span className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Referências extraídas das imagens
                </span>
                <ul className="flex flex-col gap-1 rounded-lg border bg-muted/40 p-3 text-sm">
                  {prompt.referencias.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        ) : resultado ? (
          <figure className="flex max-h-full flex-col items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={resultado.imageUrl}
              alt={cena}
              className="max-h-[75dvh] rounded-lg object-contain"
            />
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                nativeButton={false}
                render={<a href={resultado.imageUrl} download />}
              >
                <Download /> Baixar
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setReferencias([resultado.imageUrl]);
                  setEstetica("edicao");
                  setCena("");
                }}
              >
                Editar esta imagem
              </Button>
            </div>
          </figure>
        ) : (
          <p className="max-w-sm text-center text-sm text-muted-foreground">
            Descreva a cena, escolha estética, câmera e (se quiser) uma
            estranheza.{" "}
            {imagemAtiva === false
              ? "O prompt pronto aparece aqui para copiar."
              : "A imagem aparece aqui e fica salva na Galeria — ou use “Gerar prompt” para copiar o texto."}
          </p>
        )}
      </section>
    </div>
  );
}
