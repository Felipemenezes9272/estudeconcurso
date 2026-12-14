// Confiança antes de responder: cruza "quanto eu achava que sabia" com "se acertei".
// Funções puras, usadas na correção do simulado e nos relatórios.

export type Confianca = 0 | 1 | 2;

export const ROTULO_CONFIANCA: Record<Confianca, string> = {
  0: "Chutei",
  1: "Em dúvida",
  2: "Tenho certeza",
};

export function lerConfianca(v: unknown): Confianca | null {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return n === 0 || n === 1 || n === 2 ? n : null;
}

export type QuestaoConfianca = { correta: number; resposta: number | null; confianca: Confianca | null };

export type Quadrante = "domina" | "sorte" | "lacuna" | "perigo";

/** Em qual dos quatro quadrantes a questão cai; null se faltou resposta ou a confiança. */
export function quadranteDaQuestao(q: QuestaoConfianca): Quadrante | null {
  if (q.resposta === null || q.confianca === null) return null;
  const acertou = q.resposta === q.correta;
  const seguro = q.confianca === 2;
  if (acertou) return seguro ? "domina" : "sorte";
  return seguro ? "perigo" : "lacuna";
}

export const ROTULO_QUADRANTE: Record<Quadrante, string> = {
  domina: "Acertou com certeza",
  sorte: "Acertou na dúvida ou no chute",
  lacuna: "Errou sabendo que não sabia",
  perigo: "Errou com certeza",
};

export const DICA_QUADRANTE: Record<Quadrante, string> = {
  domina: "Isso você domina. Mantenha com as revisões.",
  sorte: "Acerto frágil: pode ter sido sorte. Revise antes de contar como aprendido.",
  lacuna: "Boa calibragem: você sabia que não sabia. É só estudar.",
  perigo: "O mais perigoso: você tinha certeza e estava errado. É um conceito mal fixado, estude com prioridade.",
};

export type ResumoConfianca = {
  respondidas: number;
  informadas: number;
  contagem: Record<Quadrante, number>;
  /** % de acerto nas questões em que você tinha certeza (null se não houve nenhuma). */
  acertoComCerteza: number | null;
  /** % de acerto nas questões em que estava em dúvida ou chutou (null se não houve nenhuma). */
  acertoNaDuvida: number | null;
};

export function resumirConfianca(questoes: QuestaoConfianca[]): ResumoConfianca {
  const contagem: Record<Quadrante, number> = { domina: 0, sorte: 0, lacuna: 0, perigo: 0 };
  let informadas = 0;
  for (const q of questoes) {
    const quad = quadranteDaQuestao(q);
    if (quad) {
      contagem[quad]++;
      informadas++;
    }
  }
  const certeza = contagem.domina + contagem.perigo;
  const duvida = contagem.sorte + contagem.lacuna;
  return {
    respondidas: questoes.filter((q) => q.resposta !== null).length,
    informadas,
    contagem,
    acertoComCerteza: certeza > 0 ? Math.round((contagem.domina / certeza) * 100) : null,
    acertoNaDuvida: duvida > 0 ? Math.round((contagem.sorte / duvida) * 100) : null,
  };
}

/** Leitura em uma frase da calibragem, para mostrar no resultado. */
export function leituraDaCalibragem(r: ResumoConfianca): string {
  if (r.informadas === 0) return "Marque a confiança antes de responder para ver aqui onde estão seus pontos frágeis.";
  const { perigo, sorte } = r.contagem;
  if (perigo > 0 && perigo >= sorte) {
    return `Você errou ${perigo} ${perigo === 1 ? "questão" : "questões"} com certeza. Esses são os conceitos que mais merecem revisão.`;
  }
  if (sorte > 0) {
    return `${sorte} ${sorte === 1 ? "acerto foi" : "acertos foram"} na dúvida ou no chute: ainda não dá para contar como aprendido.`;
  }
  if (r.acertoComCerteza !== null && r.acertoComCerteza >= 90) {
    return "Sua certeza está bem calibrada: quando você tem certeza, acerta.";
  }
  return "Suas respostas seguras estão de acordo com o seu conhecimento.";
}
