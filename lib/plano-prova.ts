// Plano de estudo até a prova: distribui os tópicos que faltam pelos dias disponíveis, do mais ao menos prioritário,
// reservando os últimos dias para revisão final. Funções puras; o plano é recalculado a cada visita.

import { diasEntre } from "@/lib/calendario";
import { somarDias } from "@/lib/datas";

export const FRACAO_DE_CONTEUDO = 0.75; // o resto do tempo do dia fica para as revisões e questões
export const MAX_DIAS_PLANO = 400;
export const DIAS_PADRAO = [1, 2, 3, 4, 5, 6]; // segunda a sábado
export const NOMES_DIA = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"] as const;

export type TopicoPlanejavel = {
  id: string;
  nome: string;
  materia: string;
  /** Minutos estimados para estudar o que falta neste tópico. */
  minutos: number;
  /** "novo" ainda não iniciado; "andamento" já começou; "reforco" concluído com acerto baixo. */
  situacao: "novo" | "andamento" | "reforco";
};

export type ItemDia = { topicoId: string; nome: string; materia: string; minutos: number; parcial: boolean; situacao: TopicoPlanejavel["situacao"] };
export type DiaPlano = { data: string; itens: ItemDia[]; minutos: number };

export type PlanoProva =
  | { estado: "sem-prazo"; motivo: string }
  | {
      estado: "no-prazo" | "apertado" | "inviavel";
      diasAteProva: number;
      diasDeEstudo: number;
      diasDeConteudo: number;
      revisaoFinal: { inicio: string; fim: string; dias: number } | null;
      dias: DiaPlano[];
      foraDoPlano: { nome: string; materia: string; minutos: number }[];
      minutosNecessarios: number;
      minutosCabem: number;
      /** Minutos por dia de estudo que seriam necessários para caber tudo (null se não houver dia de conteúdo). */
      minutosDiaNecessarios: number | null;
      coberturaPct: number;
    };

export function diaDaSemana(data: string): number {
  return new Date(`${data}T12:00:00Z`).getUTCDay();
}

export function lerDiasSemana(valores: unknown[]): number[] {
  const dias = valores.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n >= 0 && n <= 6);
  return [...new Set(dias)].sort((a, b) => a - b);
}

/** Estimativa de minutos para um tópico, pela dificuldade da matéria (1 a 5) e pela situação. */
export function estimarMinutos(dificuldade: number, situacao: TopicoPlanejavel["situacao"], base = 40): number {
  const d = Math.min(5, Math.max(1, Math.round(dificuldade) || 3));
  const cheio = base * (0.8 + 0.1 * d);
  const fator = situacao === "novo" ? 1 : situacao === "andamento" ? 0.5 : 0.4;
  return Math.max(10, Math.round(cheio * fator));
}

export function montarPlanoProva(opcoes: {
  hoje: string;
  dataProva: string | null;
  diasSemana: number[];
  minutosDia: number;
  margemFinal: number;
  /** Já ordenados do mais ao menos prioritário. */
  topicos: TopicoPlanejavel[];
}): PlanoProva {
  const { hoje, dataProva, minutosDia, topicos } = opcoes;
  if (!dataProva) return { estado: "sem-prazo", motivo: "Informe a data da prova para montar o plano." };
  const diasAteProva = diasEntre(hoje, dataProva);
  if (diasAteProva <= 0) return { estado: "sem-prazo", motivo: "A data da prova já passou ou é hoje. Atualize a data." };

  const permitidos = new Set(opcoes.diasSemana.length > 0 ? opcoes.diasSemana : DIAS_PADRAO);
  const horizonte = Math.min(diasAteProva, MAX_DIAS_PLANO);
  const margem = Math.min(Math.max(0, Math.floor(opcoes.margemFinal)), diasAteProva);
  const inicioMargem = diasAteProva - margem; // índice (dias a partir de hoje) em que começa a revisão final

  const capacidade = Math.max(10, Math.round(minutosDia * FRACAO_DE_CONTEUDO));
  const diasDeConteudoLista: string[] = [];
  let diasDeEstudo = 0;
  for (let i = 0; i < horizonte; i++) {
    const data = somarDias(hoje, i);
    if (!permitidos.has(diaDaSemana(data))) continue;
    diasDeEstudo++;
    if (i < inicioMargem) diasDeConteudoLista.push(data);
  }

  // Preenche os dias em ordem, dividindo um tópico entre dias quando ele não cabe inteiro.
  const dias: DiaPlano[] = diasDeConteudoLista.map((data) => ({ data, itens: [], minutos: 0 }));
  const restantes = topicos.map((t) => ({ ...t, falta: t.minutos }));
  let d = 0;
  for (const t of restantes) {
    while (t.falta > 0 && d < dias.length) {
      const livre = capacidade - dias[d].minutos;
      if (livre < 10) {
        d++;
        continue;
      }
      const dar = Math.min(t.falta, livre);
      const parcial = dar < t.minutos;
      dias[d].itens.push({ topicoId: t.id, nome: t.nome, materia: t.materia, minutos: dar, parcial, situacao: t.situacao });
      dias[d].minutos += dar;
      t.falta -= dar;
    }
  }

  const foraDoPlano = restantes
    .filter((t) => t.falta > 0)
    .map((t) => ({ nome: t.nome, materia: t.materia, minutos: t.falta }));
  const minutosNecessarios = topicos.reduce((s, t) => s + t.minutos, 0);
  const foraMin = foraDoPlano.reduce((s, t) => s + t.minutos, 0);
  const minutosCabem = diasDeConteudoLista.length * capacidade;
  const planejado = minutosNecessarios - foraMin;
  const coberturaPct = minutosNecessarios > 0 ? Math.round((planejado / minutosNecessarios) * 100) : 100;

  const estado: "no-prazo" | "apertado" | "inviavel" =
    foraDoPlano.length > 0 ? "inviavel" : minutosCabem > 0 && minutosNecessarios / minutosCabem > 0.9 ? "apertado" : "no-prazo";

  return {
    estado,
    diasAteProva,
    diasDeEstudo,
    diasDeConteudo: diasDeConteudoLista.length,
    revisaoFinal: margem > 0 ? { inicio: somarDias(dataProva, -margem), fim: somarDias(dataProva, -1), dias: margem } : null,
    dias: dias.filter((x) => x.itens.length > 0),
    foraDoPlano,
    minutosNecessarios,
    minutosCabem,
    minutosDiaNecessarios:
      diasDeConteudoLista.length > 0 ? Math.ceil(minutosNecessarios / (diasDeConteudoLista.length * FRACAO_DE_CONTEUDO)) : null,
    coberturaPct,
  };
}

/** Agrupa os dias do plano em semanas (segunda a domingo) para exibir. */
export function agruparSemanas(dias: DiaPlano[]): { inicio: string; dias: DiaPlano[] }[] {
  const semanas: { inicio: string; dias: DiaPlano[] }[] = [];
  for (const dia of dias) {
    const seg = somarDias(dia.data, -((diaDaSemana(dia.data) + 6) % 7));
    const ultima = semanas[semanas.length - 1];
    if (ultima && ultima.inicio === seg) ultima.dias.push(dia);
    else semanas.push({ inicio: seg, dias: [dia] });
  }
  return semanas;
}
