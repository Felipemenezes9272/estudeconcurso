// Regras da Arena de Cartões. Funções puras, sem React nem banco, para poderem ser testadas.

export type CartaoJogo = { id: string; topico_id: string; frente: string; verso: string; topico: string };
export type Pergunta = { cartao: CartaoJogo; opcoes: string[]; certa: number };

export const VIDAS = 3;
export const SEGUNDOS_POR_PERGUNTA = 15;
export const PERGUNTAS_POR_PARTIDA = 15;
export const MINIMO_CARTOES = 4;

const resumir = (t: string) => t.replace(/\s+/g, " ").trim();

/** Embaralha sem alterar a lista original. `sorteio` devolve um número de 0 a 1 (injetável nos testes). */
export function embaralhar<T>(lista: readonly T[], sorteio: () => number = Math.random): T[] {
  const copia = [...lista];
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(sorteio() * (i + 1));
    [copia[i], copia[j]] = [copia[j], copia[i]];
  }
  return copia;
}

/**
 * Monta a partida: cada pergunta mostra a frente do cartão e quatro respostas (o verso certo e três versos
 * de outros cartões, dando preferência ao mesmo tópico para ficarem parecidas).
 * Devolve lista vazia se não houver cartões diferentes suficientes.
 */
export function montarPartida(
  cartoes: readonly CartaoJogo[],
  quantas = PERGUNTAS_POR_PARTIDA,
  sorteio: () => number = Math.random,
): Pergunta[] {
  const validos = cartoes.filter((c) => resumir(c.frente) && resumir(c.verso));
  const versosUnicos = new Set(validos.map((c) => resumir(c.verso)));
  if (validos.length < MINIMO_CARTOES || versosUnicos.size < MINIMO_CARTOES) return [];

  return embaralhar(validos, sorteio)
    .slice(0, quantas)
    .map((cartao) => {
      const certaTexto = resumir(cartao.verso);
      const outros = validos.filter((c) => c.id !== cartao.id && resumir(c.verso) !== certaTexto);
      const mesmos = embaralhar(outros.filter((c) => c.topico_id === cartao.topico_id), sorteio);
      const demais = embaralhar(outros.filter((c) => c.topico_id !== cartao.topico_id), sorteio);
      const erradas: string[] = [];
      for (const c of [...mesmos, ...demais]) {
        const t = resumir(c.verso);
        if (!erradas.includes(t)) erradas.push(t);
        if (erradas.length === 3) break;
      }
      const opcoes = embaralhar([certaTexto, ...erradas], sorteio);
      return { cartao, opcoes, certa: opcoes.indexOf(certaTexto) };
    });
}

/** Multiplicador por sequência de acertos: x1 até 2, x2 a partir de 3, x3 a partir de 6 ... máximo x5. */
export function multiplicador(combo: number): number {
  return Math.min(5, 1 + Math.floor(Math.max(0, combo) / 3));
}

/** Pontos de um acerto: 10 base + até 10 de bônus pela rapidez, vezes o multiplicador do combo (já com este acerto). */
export function pontosDoAcerto(segundosRestantes: number, comboAntes: number): number {
  const rapidez = Math.round(Math.max(0, Math.min(SEGUNDOS_POR_PERGUNTA, segundosRestantes)) / SEGUNDOS_POR_PERGUNTA * 10);
  return (10 + rapidez) * multiplicador(comboAntes + 1);
}

/** Nível pelo total de pontos de todas as partidas: cada nível pede um pouco mais que o anterior. */
export function nivelDoJogador(pontosTotais: number): { nivel: number; noNivel: number; paraProximo: number } {
  let nivel = 1;
  let resto = Math.max(0, Math.floor(pontosTotais));
  let degrau = 200;
  while (resto >= degrau) {
    resto -= degrau;
    nivel++;
    degrau += 100;
  }
  return { nivel, noNivel: resto, paraProximo: degrau };
}

export function tituloDoDesempenho(acertos: number, total: number): string {
  if (total === 0) return "Partida encerrada";
  const taxa = acertos / total;
  if (taxa === 1) return "Gabaritou!";
  if (taxa >= 0.8) return "Mandou bem";
  if (taxa >= 0.5) return "Está no caminho";
  return "Hora de revisar esses cartões";
}
