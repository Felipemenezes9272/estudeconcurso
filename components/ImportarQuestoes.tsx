"use client";

import { useState } from "react";
import { salvarQuestoesBanco } from "@/app/actions";
import type { QuestaoBanco } from "@/lib/banco-questoes";
import type { TopicoOpcao } from "@/lib/consultas";
import { LETRAS } from "@/lib/simulados";

export default function ImportarQuestoes({ topicos }: { topicos: TopicoOpcao[] }) {
  const [lendo, setLendo] = useState(false);
  const [erro, setErro] = useState("");
  const [questoes, setQuestoes] = useState<QuestaoBanco[] | null>(null);
  const [marcadas, setMarcadas] = useState<boolean[]>([]);
  const [fonte, setFonte] = useState("");
  const [topicoId, setTopicoId] = useState("");

  async function ler(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setErro("");
    const dados = new FormData(e.currentTarget);
    const arquivo = dados.get("pdf");
    if (!(arquivo instanceof File) || arquivo.size === 0) {
      setErro("Escolha um arquivo PDF.");
      return;
    }
    setLendo(true);
    try {
      const resposta = await fetch("/api/banco-questoes", { method: "POST", body: dados });
      const json = (await resposta.json().catch(() => ({}))) as { erro?: string; fonte?: string; questoes?: QuestaoBanco[] };
      if (!resposta.ok || !json.questoes) {
        setErro(json.erro ?? "Não foi possível ler as questões.");
      } else {
        setQuestoes(json.questoes);
        setMarcadas(json.questoes.map(() => true));
        setFonte(json.fonte || arquivo.name.replace(/\.pdf$/i, ""));
      }
    } catch {
      setErro("Falha de conexão. Verifique a internet e tente de novo.");
    }
    setLendo(false);
  }

  function mudarGabarito(i: number, correta: number) {
    setQuestoes((atual) => (atual ? atual.map((q, j) => (j === i ? { ...q, correta, gabaritoPdf: true } : q)) : atual));
  }

  if (questoes) {
    const escolhidas = questoes.filter((_, i) => marcadas[i]);
    const semGabarito = escolhidas.filter((q) => !q.gabaritoPdf).length;
    return (
      <div className="stack">
        <p>
          Encontrei <strong>{questoes.length}</strong> questões. Confira, ajuste o gabarito se precisar e desmarque as que não
          quiser guardar.
        </p>
        {semGabarito > 0 && (
          <p className="aviso atencao">
            {semGabarito} {semGabarito === 1 ? "questão não tinha gabarito" : "questões não tinham gabarito"} no PDF; a IA resolveu.
            Confira as marcadas com “gabarito da IA”.
          </p>
        )}

        {questoes.map((q, i) => (
          <div key={i} className={`questao-importada${marcadas[i] ? "" : " desmarcada"}`}>
            <label className="questao-topo">
              <input
                type="checkbox"
                checked={marcadas[i]}
                onChange={(e) => setMarcadas((m) => m.map((v, j) => (j === i ? e.target.checked : v)))}
              />
              <span>
                <strong>Questão {i + 1}</strong>{" "}
                <span className="tag">{q.tipo === "certo_errado" ? "Certo ou errado" : "Múltipla escolha"}</span>
                {!q.gabaritoPdf && <span className="tag aviso-tag">gabarito da IA</span>}
              </span>
            </label>
            <p className="questao-enunciado">{q.enunciado}</p>
            <ul className="questao-alternativas">
              {q.alternativas.map((a, j) => (
                <li key={j} className={j === q.correta ? "correta" : undefined}>
                  {q.tipo === "multipla" ? `${LETRAS[j]}) ` : ""}
                  {a}
                </li>
              ))}
            </ul>
            <label className="questao-gabarito">
              Gabarito
              <select value={q.correta} onChange={(e) => mudarGabarito(i, Number(e.target.value))}>
                {q.alternativas.map((a, j) => (
                  <option key={j} value={j}>
                    {q.tipo === "multipla" ? LETRAS[j] : a}
                  </option>
                ))}
              </select>
            </label>
          </div>
        ))}

        <form action={salvarQuestoesBanco} className="stack">
          <input type="hidden" name="questoes" value={JSON.stringify(escolhidas)} />
          <div className="row">
            <label style={{ flex: 1, minWidth: 220 }}>
              Nome da prova ou material
              <input name="fonte" value={fonte} onChange={(e) => setFonte(e.target.value)} maxLength={150} />
            </label>
            <label style={{ flex: 1, minWidth: 220 }}>
              Tópico do edital (opcional)
              <select name="topico_id" value={topicoId} onChange={(e) => setTopicoId(e.target.value)}>
                <option value="">Não vincular</option>
                {topicos.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.rotulo}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="acoes">
            <button className="primario" disabled={escolhidas.length === 0}>
              Salvar {escolhidas.length} {escolhidas.length === 1 ? "questão" : "questões"} no banco
            </button>
            <button type="button" onClick={() => setQuestoes(null)}>
              Descartar
            </button>
          </div>
        </form>
      </div>
    );
  }

  return (
    <form onSubmit={ler} className="stack">
      <label>
        PDF com questões (prova, lista ou caderno, até 4 MB)
        <input name="pdf" type="file" accept="application/pdf" required disabled={lendo} />
      </label>
      <label>
        Páginas a ler (opcional)
        <input name="paginas" placeholder="Ex.: 1-8" disabled={lendo} />
        <span className="muted" style={{ fontSize: "0.85rem" }}>
          Cada leitura traz até 30 questões. Em PDFs longos, importe por partes (1-8, depois 9-16...). Questões repetidas são
          ignoradas.
        </span>
      </label>
      {erro && (
        <p className="aviso erro" role="alert">
          {erro}
        </p>
      )}
      <button className="primario" disabled={lendo}>
        {lendo ? "Lendo as questões… (pode levar alguns minutos, não feche a página)" : "Ler questões do PDF"}
      </button>
    </form>
  );
}
