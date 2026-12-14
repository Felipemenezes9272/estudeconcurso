// Banco de questões: extração de questões que já existem num PDF (provas, listas), validação e sorteio.

export type TipoBanco = "multipla" | "certo_errado";

export type QuestaoBanco = {
  enunciado: string;
  alternativas: string[];
  correta: number;
  gabaritoPdf: boolean;
  explicacao: string;
  tipo: TipoBanco;
};

export const MAX_EXTRAIDAS = 30;

export function promptExtracao(limite = MAX_EXTRAIDAS): string {
  return `Você está digitalizando questões de concursos públicos de um PDF para um banco de questões. COPIE as questões que já existem no PDF; não crie questões novas.

- fonte: nome da prova ou do material (ex.: "FGV – Analista – 2023"), se aparecer no PDF; senão, vazio.
- questoes: até ${limite} questões, na ordem em que aparecem.
- enunciado: texto completo da questão, incluindo textos de apoio e comandos ("Assinale a alternativa..."), fiel ao original. Não inclua o número da questão nem as alternativas aqui.
- alternativas: o texto de cada alternativa, na ordem, SEM a letra ("A)", "b.") no começo. Questões de múltipla escolha têm 4 ou 5 alternativas. Questões de certo ou errado (estilo Cebraspe) têm alternativas ["Certo", "Errado"].
- correta: índice (começando em 0) da alternativa correta. Procure o gabarito no PDF (quadro de gabarito, "Gabarito:", resposta comentada). Se o PDF tiver o gabarito, use-o e marque gabarito_no_pdf = true. Se não tiver, resolva a questão você mesmo e marque gabarito_no_pdf = false.
- explicacao: o comentário do PDF, se houver; senão, uma frase curta justificando a resposta.
- PULE questões que dependem de imagem, figura, gráfico ou tabela que não dá para transcrever em texto, questões anuladas e questões cortadas pelo fim das páginas.
- Escreva em português do Brasil. Não invente nada que não esteja no PDF.`;
}

const ALTERNATIVA = { type: "STRING" };
export const ESQUEMA_EXTRACAO = {
  type: "OBJECT",
  properties: {
    fonte: { type: "STRING" },
    questoes: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          enunciado: { type: "STRING" },
          alternativas: { type: "ARRAY", items: ALTERNATIVA },
          correta: { type: "INTEGER" },
          gabarito_no_pdf: { type: "BOOLEAN" },
          explicacao: { type: "STRING" },
        },
        required: ["enunciado", "alternativas", "correta", "gabarito_no_pdf"],
      },
    },
  },
  required: ["questoes"],
} as const;

function str(v: unknown, max: number): string {
  return typeof v === "string" ? v.replace(/[ \t]+/g, " ").trim().slice(0, max) : "";
}

/** Tira "A)", "b." ou "1 -" do começo das alternativas. */
function semMarcador(t: string): string {
  return t.replace(/^\(?[A-Ea-e1-5][).:-]\s+/, "").trim();
}

const EH_CERTO = /^(certo|c|verdadeiro|v)\.?$/i;
const EH_ERRADO = /^(errado|e|falso|f)\.?$/i;

/** Chave para detectar a mesma questão importada duas vezes. */
export function chaveDaQuestao(enunciado: string): string {
  return enunciado
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .slice(0, 240);
}

/** Valida as questões devolvidas pela IA (ou editadas na tela). Descarta as malformadas em vez de salvá-las erradas. */
export function normalizarExtraidas(bruto: unknown, limite = MAX_EXTRAIDAS): { fonte: string; questoes: QuestaoBanco[] } {
  const o = (bruto && typeof bruto === "object" ? bruto : {}) as Record<string, unknown>;
  const lista = Array.isArray(o.questoes) ? o.questoes : [];
  const vistos = new Set<string>();
  const questoes: QuestaoBanco[] = [];

  for (const item of lista) {
    if (questoes.length >= limite) break;
    const q = (item && typeof item === "object" ? item : {}) as Record<string, unknown>;
    const enunciado = str(q.enunciado, 4000);
    const correta = Number(q.correta);
    if (!enunciado || !Number.isInteger(correta) || correta < 0) continue;

    const brutas = (Array.isArray(q.alternativas) ? q.alternativas : []).map((a) => semMarcador(str(a, 800)));
    if (brutas.some((a) => !a)) continue;

    let alternativas: string[];
    let tipo: TipoBanco;
    if (brutas.length === 2 && brutas.some((a) => EH_CERTO.test(a)) && brutas.some((a) => EH_ERRADO.test(a))) {
      // Garante a ordem Certo (0) e Errado (1), ajustando o gabarito se vier invertido.
      alternativas = ["Certo", "Errado"];
      tipo = "certo_errado";
      if (correta > 1) continue;
      const certaOriginal = brutas[correta];
      const indice = EH_CERTO.test(certaOriginal) ? 0 : 1;
      q.correta = indice;
    } else if (brutas.length === 4 || brutas.length === 5) {
      if (new Set(brutas.map((a) => a.toLowerCase())).size !== brutas.length) continue;
      if (correta >= brutas.length) continue;
      alternativas = brutas;
      tipo = "multipla";
    } else {
      continue;
    }

    const chave = chaveDaQuestao(enunciado);
    if (!chave || vistos.has(chave)) continue;
    vistos.add(chave);
    questoes.push({
      enunciado,
      alternativas,
      correta: tipo === "certo_errado" ? Number(q.correta) : correta,
      gabaritoPdf: q.gabarito_no_pdf === true || q.gabaritoPdf === true,
      explicacao: str(q.explicacao, 1500),
      tipo,
    });
  }
  return { fonte: str(o.fonte, 150), questoes };
}

/** Sorteia `quantidade` itens sem repetir. `sorteio` devolve 0 a 1 (injetável nos testes). */
export function sortear<T>(lista: readonly T[], quantidade: number, sorteio: () => number = Math.random): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(sorteio() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia.slice(0, Math.max(0, quantidade));
}

export const MIN_SIMULADO_BANCO = 3;
export const MAX_SIMULADO_BANCO = 60;
export function limitarQuantidadeBanco(v: unknown): number {
  const n = Math.round(Number(v));
  if (!Number.isFinite(n)) return 10;
  return Math.min(MAX_SIMULADO_BANCO, Math.max(MIN_SIMULADO_BANCO, n));
}
