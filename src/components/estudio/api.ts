/** Chamada às rotas /api/estudio: devolve o JSON ou lança Error com a mensagem do servidor. */
export async function api<T>(caminho: string, init?: { method?: string; body?: unknown }): Promise<T> {
  const res = await fetch(`/api/estudio/${caminho}`, {
    method: init?.method || (init?.body ? "POST" : "GET"),
    headers: init?.body ? { "Content-Type": "application/json" } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const dados = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((dados as { error?: string }).error || `Erro ${res.status}`);
  return dados as T;
}

/** Lê um arquivo de imagem e reduz para no máx. 1536px (JPEG), para não mandar fotos de 10 MB. */
export function lerImagem(arquivo: File, lado = 1536): Promise<string> {
  return new Promise((ok, falha) => {
    if (!/^image\/(png|jpe?g|webp)$/.test(arquivo.type)) return falha(new Error("Use PNG, JPG ou WebP."));
    const url = URL.createObjectURL(arquivo);
    const img = new Image();
    img.onload = () => {
      const escala = Math.min(1, lado / Math.max(img.width, img.height));
      const c = document.createElement("canvas");
      c.width = Math.round(img.width * escala);
      c.height = Math.round(img.height * escala);
      c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      ok(c.toDataURL("image/jpeg", 0.9));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      falha(new Error("Não foi possível ler a imagem."));
    };
    img.src = url;
  });
}

export type ImagemGaleria = {
  id: string;
  imageUrl: string;
  prompt: string;
  modelId: string;
  metadata: Record<string, unknown> | null;
  createdAt: string;
  publicada: boolean;
};
export type EsteticaSalva = { id: string; nome: string; descricao: string; dados: Record<string, unknown>; capaUrl: string | null };
export type Personagem = { id: string; nome: string; descricao: string; referencias: string[] };
export type CenaIdeia = { titulo: string; acao: string; prompt: string };
export type Ideia = { id: string; categoria: string; titulo: string; gancho: string; resumo?: string; fontes?: string[]; cenas: CenaIdeia[] };

/** O que a tela Criar recebe quando outra tela manda "usar isto". */
export type Rascunho = { cena?: string; referencias?: string[]; estetica?: string };
