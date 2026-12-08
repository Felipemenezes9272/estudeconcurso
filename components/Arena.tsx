"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { salvarPartida } from "@/app/actions";
import {
  MINIMO_CARTOES,
  montarPartida,
  multiplicador,
  nivelDoJogador,
  pontosDoAcerto,
  PERGUNTAS_POR_PARTIDA,
  SEGUNDOS_POR_PERGUNTA,
  tituloDoDesempenho,
  VIDAS,
  type CartaoJogo,
  type Pergunta,
} from "@/lib/jogo";

type Fase = "menu" | "jogando" | "fim";
type Resposta = { escolhida: number | null }; // null = o tempo acabou

export default function Arena({
  cartoes,
  recorde,
  nivel,
  partidasJogadas,
  guardaRecorde,
}: {
  cartoes: CartaoJogo[];
  recorde: number;
  nivel: { nivel: number; noNivel: number; paraProximo: number };
  partidasJogadas: number;
  guardaRecorde: boolean;
}) {
  const [fase, setFase] = useState<Fase>("menu");
  const [perguntas, setPerguntas] = useState<Pergunta[]>([]);
  const [indice, setIndice] = useState(0);
  const [pontos, setPontos] = useState(0);
  const [vidas, setVidas] = useState(VIDAS);
  const [combo, setCombo] = useState(0);
  const [melhorCombo, setMelhorCombo] = useState(0);
  const [acertos, setAcertos] = useState(0);
  const [resposta, setResposta] = useState<Resposta | null>(null);
  const [decimos, setDecimos] = useState(SEGUNDOS_POR_PERGUNTA * 10);
  const [ganho, setGanho] = useState(0);
  const [erradas, setErradas] = useState<Pergunta[]>([]);
  const [salvo, setSalvo] = useState<"nao" | "sim" | "falhou">("nao");
  const [novoRecorde, setNovoRecorde] = useState(false);
  const restante = useRef(decimos);
  restante.current = decimos;

  const pode = cartoes.length >= MINIMO_CARTOES;
  const atual = perguntas[indice];

  const iniciar = useCallback(() => {
    const p = montarPartida(cartoes);
    if (p.length === 0) return;
    setPerguntas(p);
    setIndice(0);
    setPontos(0);
    setVidas(VIDAS);
    setCombo(0);
    setMelhorCombo(0);
    setAcertos(0);
    setResposta(null);
    setErradas([]);
    setSalvo("nao");
    setNovoRecorde(false);
    setDecimos(SEGUNDOS_POR_PERGUNTA * 10);
    setFase("jogando");
  }, [cartoes]);

  const responder = useCallback(
    (escolhida: number | null) => {
      if (!atual || resposta) return;
      setResposta({ escolhida });
      if (escolhida === atual.certa) {
        const g = pontosDoAcerto(restante.current / 10, combo);
        setGanho(g);
        setPontos((p) => p + g);
        setCombo((c) => {
          const n = c + 1;
          setMelhorCombo((m) => Math.max(m, n));
          return n;
        });
        setAcertos((a) => a + 1);
      } else {
        setGanho(0);
        setCombo(0);
        setVidas((v) => v - 1);
        setErradas((e) => [...e, atual]);
      }
    },
    [atual, resposta, combo],
  );

  // Cronômetro da pergunta: décimos de segundo.
  useEffect(() => {
    if (fase !== "jogando" || resposta) return;
    const id = setInterval(() => {
      setDecimos((d) => {
        if (d <= 1) {
          clearInterval(id);
          return 0;
        }
        return d - 1;
      });
    }, 100);
    return () => clearInterval(id);
  }, [fase, resposta, indice]);

  useEffect(() => {
    if (fase === "jogando" && !resposta && decimos === 0) responder(null);
  }, [decimos, fase, resposta, responder]);

  const terminou = useMemo(() => fase === "jogando" && vidas <= 0, [fase, vidas]);

  function seguir() {
    const fimDoBaralho = indice + 1 >= perguntas.length;
    if (vidas <= 0 || fimDoBaralho) {
      setFase("fim");
      return;
    }
    setIndice((i) => i + 1);
    setResposta(null);
    setDecimos(SEGUNDOS_POR_PERGUNTA * 10);
  }

  // Atalhos: 1 a 4 respondem; Enter ou espaço avançam.
  useEffect(() => {
    if (fase !== "jogando") return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (!resposta && ["1", "2", "3", "4"].includes(e.key)) responder(Number(e.key) - 1);
      else if (resposta && (e.key === "Enter" || e.key === " ")) {
        e.preventDefault();
        seguir();
      }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  });

  // Ao terminar, guarda a partida uma única vez.
  useEffect(() => {
    if (fase !== "fim" || salvo !== "nao") return;
    setSalvo("sim");
    setNovoRecorde(pontos > recorde && pontos > 0);
    if (!guardaRecorde || perguntas.length === 0) return;
    salvarPartida({ pontos, acertos, total: indice + 1, melhorCombo })
      .then((r) => setSalvo(r.ok ? "sim" : "falhou"))
      .catch(() => setSalvo("falhou"));
  }, [fase, salvo, pontos, acertos, indice, melhorCombo, recorde, guardaRecorde, perguntas.length]);

  const mult = multiplicador(combo + 1);
  const progresso = nivel.paraProximo > 0 ? Math.round((nivel.noNivel / nivel.paraProximo) * 100) : 0;

  if (fase === "menu") {
    return (
      <section className="card arena-menu">
        <div className="arena-placar-menu">
          <div className="stat">
            <div className="valor">Nível {nivel.nivel}</div>
            <div className="rotulo">
              {nivel.noNivel}/{nivel.paraProximo} para o próximo
            </div>
            <div className="barra" aria-hidden="true">
              <span style={{ width: `${progresso}%` }} />
            </div>
          </div>
          <div className="stat">
            <div className="valor">{recorde}</div>
            <div className="rotulo">recorde em {partidasJogadas} {partidasJogadas === 1 ? "partida" : "partidas"}</div>
          </div>
        </div>

        <h2>Como jogar</h2>
        <ul className="arena-regras">
          <li>
            Você vê a <strong>frente</strong> de um cartão e escolhe o <strong>verso</strong> certo entre 4 respostas.
          </li>
          <li>
            Tem {VIDAS} vidas e {SEGUNDOS_POR_PERGUNTA} segundos por pergunta. Errar ou deixar o tempo acabar tira uma vida.
          </li>
          <li>Acertos seguidos multiplicam os pontos (até x5). Responder rápido dá bônus.</li>
          <li>No teclado, as teclas 1 a 4 respondem e Enter avança.</li>
        </ul>

        {pode ? (
          <button className="primario arena-iniciar" onClick={iniciar}>
            Jogar ({Math.min(PERGUNTAS_POR_PARTIDA, cartoes.length)} perguntas)
          </button>
        ) : (
          <p className="aviso info">
            O jogo precisa de pelo menos {MINIMO_CARTOES} cartões com respostas diferentes. Você tem {cartoes.length}.{" "}
            <Link href="/flashcards">Criar cartões</Link>
          </p>
        )}
        {!guardaRecorde && (
          <p className="muted">Para guardar recorde e nível, rode o SQL da fase 13 no Supabase (supabase/fase13_jogo.sql).</p>
        )}
      </section>
    );
  }

  if (fase === "fim") {
    const total = indice + 1;
    return (
      <section className="card arena-fim">
        <h2>{tituloDoDesempenho(acertos, total)}</h2>
        {novoRecorde && <p className="arena-recorde">Novo recorde!</p>}
        <div className="grid">
          <div className="stat destaque">
            <div className="valor">{pontos}</div>
            <div className="rotulo">pontos</div>
          </div>
          <div className="stat">
            <div className="valor">
              {acertos}/{total}
            </div>
            <div className="rotulo">acertos</div>
          </div>
          <div className="stat">
            <div className="valor">x{Math.max(1, multiplicador(melhorCombo))}</div>
            <div className="rotulo">melhor combo ({melhorCombo} seguidos)</div>
          </div>
        </div>
        {salvo === "falhou" && <p className="muted">Não consegui guardar esta partida.</p>}

        {erradas.length > 0 && (
          <>
            <h3>Para revisar</h3>
            <ul className="lista">
              {erradas.map((p) => (
                <li key={p.cartao.id} style={{ display: "block" }}>
                  <strong>{p.cartao.frente}</strong>
                  <div className="muted">{p.opcoes[p.certa]}</div>
                </li>
              ))}
            </ul>
          </>
        )}

        <div className="acoes-linha">
          <button className="primario" onClick={iniciar}>
            Jogar de novo
          </button>
          <button onClick={() => setFase("menu")}>Voltar ao início</button>
        </div>
      </section>
    );
  }

  const acertou = resposta && resposta.escolhida === atual.certa;
  const fracao = decimos / (SEGUNDOS_POR_PERGUNTA * 10);

  return (
    <section className="card arena-jogo" aria-live="polite">
      <div className="arena-topo">
        <span className="arena-vidas" aria-label={`${vidas} ${vidas === 1 ? "vida" : "vidas"}`}>
          {Array.from({ length: VIDAS }, (_, i) => (
            <i key={i} className={i < vidas ? "cheia" : "vazia"} />
          ))}
        </span>
        <span className="arena-pontos">{pontos} pontos</span>
        <span className={`arena-combo${combo >= 3 ? " quente" : ""}`}>
          {combo > 0 ? `Combo ${combo} · x${multiplicador(combo)}` : "Sem combo"}
        </span>
      </div>

      <div className={`arena-tempo${fracao < 0.34 ? " acabando" : ""}`} role="timer" aria-label={`${Math.ceil(decimos / 10)} segundos`}>
        <span style={{ width: `${fracao * 100}%` }} />
      </div>

      <p className="muted arena-contagem">
        Pergunta {indice + 1} de {perguntas.length}
        {atual.cartao.topico && ` · ${atual.cartao.topico}`}
      </p>
      <h2 className="arena-pergunta" key={atual.cartao.id}>
        {atual.cartao.frente}
      </h2>

      <div className="arena-opcoes">
        {atual.opcoes.map((op, i) => {
          let estado = "";
          if (resposta) {
            if (i === atual.certa) estado = " certa";
            else if (i === resposta.escolhida) estado = " errada";
            else estado = " apagada";
          }
          return (
            <button key={i} className={`arena-opcao${estado}`} onClick={() => responder(i)} disabled={!!resposta}>
              <span className="arena-tecla">{i + 1}</span>
              <span>{op}</span>
            </button>
          );
        })}
      </div>

      {resposta && (
        <div className={`arena-feedback ${acertou ? "ok" : "erro"}`} role="status">
          <strong>
            {acertou
              ? `Certo! +${ganho} pontos${mult > 1 ? ` (x${multiplicador(combo)})` : ""}`
              : resposta.escolhida === null
                ? "O tempo acabou."
                : "Não foi dessa vez."}
          </strong>
          {!acertou && <span>Resposta: {atual.opcoes[atual.certa]}</span>}
          <button className="primario" onClick={seguir} autoFocus>
            {terminou || indice + 1 >= perguntas.length ? "Ver resultado" : "Próxima"}
          </button>
        </div>
      )}
    </section>
  );
}
