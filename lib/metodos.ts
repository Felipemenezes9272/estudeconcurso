// Metodologias de estudo que a IA pode montar para um tópico. Cada uma é um tipo de conteúdo salvo.

export type TipoConteudo = "texto" | "aula" | "mapa" | "feynman" | "cornell" | "macetes" | "questoes";

export const TIPOS: TipoConteudo[] = ["texto", "aula", "mapa", "feynman", "cornell", "macetes", "questoes"];

export const ROTULO_TIPO: Record<TipoConteudo, string> = {
  texto: "Resumo",
  aula: "Aula completa",
  mapa: "Mapa mental",
  feynman: "Método Feynman",
  cornell: "Notas Cornell",
  macetes: "Macetes e mnemônicos",
  questoes: "Questões comentadas",
};

export const DESCRICAO_TIPO: Record<TipoConteudo, string> = {
  texto: "O essencial do tópico, o que cai em prova e pegadinhas.",
  aula: "Aula com objetivos, exercícios com gabarito e roteiro de tempo.",
  mapa: "Árvore interativa com os ramos do assunto, para ver tudo de uma vez.",
  feynman: "Explicação simples, analogias e perguntas para você explicar com as próprias palavras.",
  cornell: "Anotações em colunas: perguntas-chave, notas e resumo final.",
  macetes: "Mnemônicos, siglas e truques para memorizar listas e regras.",
  questoes: "Questões no estilo de prova, com comentário de cada alternativa.",
};

export function tipoConteudoValido(v: unknown): TipoConteudo {
  return TIPOS.includes(v as TipoConteudo) ? (v as TipoConteudo) : "texto";
}

const REGRAS_COMUNS = `- Escreva em português, em markdown, indo direto ao conteúdo (sem introdução sobre o pedido).
- Nunca invente artigo de lei, súmula, jurisprudência ou número; cite somente o que tiver certeza ou confirmado na pesquisa.
- Se a banca for conhecida, adapte ao estilo dela apenas se houver base para isso.`;

/** Prompts dos métodos em texto (resumo e aula continuam na rota, por terem mais opções). */
export function promptDoMetodo(tipo: "feynman" | "cornell" | "macetes" | "questoes", contexto: string): { prompt: string; tokens: number } {
  switch (tipo) {
    case "feynman":
      return {
        tokens: 6144,
        prompt: `Você é um tutor que usa a Técnica de Feynman para ensinar tópicos de concursos públicos brasileiros.

${contexto}

Monte, com títulos "##": "Explicação simples" (como explicar a uma pessoa leiga, em até 250 palavras, sem jargão), "Analogia" (uma analogia do dia a dia), "Onde a explicação costuma falhar" (3 a 5 lacunas ou confusões comuns), "Agora explique você" (5 perguntas para o aluno responder em voz alta ou por escrito, sem a resposta) e "Versão técnica" (o conceito com a precisão exigida em prova, em até 200 palavras).
${REGRAS_COMUNS}`,
      };
    case "cornell":
      return {
        tokens: 6144,
        prompt: `Você é um professor que prepara anotações no método Cornell para concursos públicos brasileiros.

${contexto}

Monte, com títulos "##": "Palavras-chave" (lista de 6 a 10 termos), "Perguntas-chave" (6 a 10 perguntas que o aluno deve saber responder), "Anotações" (o conteúdo organizado em tópicos curtos, com negrito nos termos essenciais; cerca de 500 palavras) e "Resumo final" (um parágrafo de até 80 palavras).
${REGRAS_COMUNS}`,
      };
    case "macetes":
      return {
        tokens: 4096,
        prompt: `Você é um professor especialista em memorização para concursos públicos brasileiros.

${contexto}

Crie material de memorização, com títulos "##": "Siglas e mnemônicos" (5 a 8 itens; para cada um, a sigla ou frase, o que ela lembra e como usar), "Listas para decorar" (as listas e prazos que costumam cair, no formato certo), "Associações visuais" (3 a 4 imagens mentais para fixar conceitos difíceis) e "Erros de memória comuns" (3 a 5 trocas que o aluno costuma fazer).
${REGRAS_COMUNS}`,
      };
    case "questoes":
      return {
        tokens: 8192,
        prompt: `Você é um elaborador de questões de concursos públicos brasileiros.

${contexto}

Crie 8 questões inéditas no estilo de prova (4 de certo/errado e 4 de múltipla escolha com alternativas A a D). Para cada questão use o título "##" com o número, o enunciado, as alternativas (nas de múltipla escolha) e, logo abaixo, "Gabarito" e "Comentário" explicando por que a certa está certa e por que as demais estão erradas, em até 80 palavras. Misture níveis de dificuldade e inclua pelo menos duas pegadinhas típicas.
${REGRAS_COMUNS}`,
      };
  }
}

export function promptDoMapa(contexto: string): string {
  return `Você é um professor que monta mapas mentais para estudar para concursos públicos brasileiros.

${contexto}

Monte um mapa mental do tópico em português. Regras:
- titulo: o tema central (curto).
- ramos: de 5 a 8 ramos principais, cobrindo o conteúdo na ordem em que se aprende; cada ramo tem filhos (subtópicos, de 2 a 5) e cada subtópico pode ter filhos com detalhes, exemplos, prazos ou pegadinhas (de 0 a 4).
- Cada nó é uma frase curta, de no máximo 12 palavras, sem pontuação final.
- Nunca invente artigo de lei, súmula ou número; se não tiver certeza, descreva o conceito sem citar o artigo.`;
}
