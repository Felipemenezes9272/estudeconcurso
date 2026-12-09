// Mapa mental gerado pela IA: raiz, ramos e até dois níveis de subtópicos. Funções puras e testáveis.

export type NoMapa = { titulo: string; filhos: NoMapa[] };

const MAX_RAMOS = 8;
const MAX_FILHOS = 6;
const MAX_NETOS = 5;
const MAX_TITULO = 100;

const limpar = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, MAX_TITULO) : "");

/** nivel 1 = ramo, 2 = subtópico, 3 = detalhe (sem filhos). */
function no(v: unknown, nivel: number): NoMapa | null {
  if (!v || typeof v !== "object") return null;
  const o = v as { titulo?: unknown; filhos?: unknown };
  const titulo = limpar(o.titulo);
  if (!titulo) return null;
  const filhos =
    nivel < 3 && Array.isArray(o.filhos)
      ? o.filhos
          .map((f) => no(f, nivel + 1))
          .filter((f): f is NoMapa => f !== null)
          .slice(0, nivel === 1 ? MAX_FILHOS : MAX_NETOS)
      : [];
  return { titulo, filhos };
}

/** Aceita a resposta da IA (ou o JSON salvo) e devolve a árvore limpa, ou null se não houver mapa aproveitável. */
export function normalizarMapa(dados: unknown): NoMapa | null {
  if (!dados || typeof dados !== "object") return null;
  const o = dados as { titulo?: unknown; ramos?: unknown; filhos?: unknown };
  const titulo = limpar(o.titulo);
  const lista = Array.isArray(o.ramos) ? o.ramos : Array.isArray(o.filhos) ? o.filhos : [];
  if (!titulo) return null;
  const filhos = lista
    .map((r) => no(r, 1))
    .filter((r): r is NoMapa => r !== null)
    .slice(0, MAX_RAMOS);
  return filhos.length > 0 ? { titulo, filhos } : null;
}

export function lerMapaSalvo(texto: string): NoMapa | null {
  try {
    return normalizarMapa(JSON.parse(texto));
  } catch {
    return null;
  }
}

export function contarNos(raiz: NoMapa): number {
  return 1 + raiz.filhos.reduce((s, f) => s + contarNos(f), 0);
}

/** Versão em texto (lista com recuo), útil para copiar ou gerar cartões a partir do mapa. */
export function mapaEmTexto(raiz: NoMapa): string {
  const linhas = [`# ${raiz.titulo}`];
  const visitar = (n: NoMapa, nivel: number) => {
    linhas.push(`${"  ".repeat(nivel)}- ${n.titulo}`);
    n.filhos.forEach((f) => visitar(f, nivel + 1));
  };
  raiz.filhos.forEach((f) => visitar(f, 0));
  return linhas.join("\n");
}

const NO3 = {
  type: "OBJECT",
  properties: { titulo: { type: "STRING" } },
  required: ["titulo"],
};
const NO2 = {
  type: "OBJECT",
  properties: { titulo: { type: "STRING" }, filhos: { type: "ARRAY", items: NO3 } },
  required: ["titulo", "filhos"],
};
const NO1 = {
  type: "OBJECT",
  properties: { titulo: { type: "STRING" }, filhos: { type: "ARRAY", items: NO2 } },
  required: ["titulo", "filhos"],
};
export const ESQUEMA_MAPA = {
  type: "OBJECT",
  properties: { titulo: { type: "STRING" }, ramos: { type: "ARRAY", items: NO1 } },
  required: ["titulo", "ramos"],
};
