import Link from "next/link";
import { excluirQuestaoBanco, importarQuestoesDeSimulados, montarSimuladoDoBanco } from "@/app/actions";
import BotaoConfirmar from "@/components/BotaoConfirmar";
import ImportarQuestoes from "@/components/ImportarQuestoes";
import { MAX_SIMULADO_BANCO, MIN_SIMULADO_BANCO } from "@/lib/banco-questoes";
import { listarTopicosParaSelecao } from "@/lib/consultas";
import { LETRAS } from "@/lib/simulados";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Banco de questões · Estudos para Concursos" };

type Linha = {
  id: string;
  topico_id: string | null;
  fonte: string | null;
  tipo: "multipla" | "certo_errado";
  enunciado: string;
  alternativas: string[];
  correta: number;
  gabarito_pdf: boolean;
  origem: string | null;
  topicos: { nome: string; materias: { nome: string } | null } | null;
};

export default async function BancoPage({
  searchParams,
}: {
  searchParams: Promise<{ salvas?: string; repetidas?: string; fonte?: string; tipo?: string; mostrar?: string }>;
}) {
  const { salvas, repetidas, fonte: filtroFonte, tipo: filtroTipo, mostrar } = await searchParams;
  const supabase = await createClient();

  const [topicos, consulta] = await Promise.all([
    listarTopicosParaSelecao(supabase),
    supabase
      .from("banco_questoes")
      .select("id, topico_id, fonte, tipo, enunciado, alternativas, correta, gabarito_pdf, origem, topicos(nome, materias(nome))")
      .is("deleted_at", null)
      .order("created_at", { ascending: false })
      .limit(2000),
  ]);

  if (consulta.error) {
    return (
      <>
        <h1>Banco de questões</h1>
        <p className="aviso erro">
          Falta uma atualização no banco. No Supabase, abra o SQL Editor e execute o arquivo{" "}
          <code>supabase/fase15_banco_questoes.sql</code> uma vez. Depois, recarregue esta página.
        </p>
      </>
    );
  }

  const todas = (consulta.data ?? []) as unknown as Linha[];
  const multipla = todas.filter((q) => q.tipo === "multipla").length;
  const certoErrado = todas.length - multipla;
  const fontes = [...new Set(todas.map((q) => q.fonte).filter((f): f is string => !!f))].sort();
  const comTopico = new Set(todas.map((q) => q.topico_id).filter((t): t is string => !!t));

  const lista = todas.filter(
    (q) => (!filtroFonte || q.fonte === filtroFonte) && (!filtroTipo || q.tipo === filtroTipo),
  );
  const limite = mostrar === "tudo" ? lista.length : 20;
  const voltar = `/simulados/banco${filtroFonte || filtroTipo ? `?${new URLSearchParams({ ...(filtroFonte && { fonte: filtroFonte }), ...(filtroTipo && { tipo: filtroTipo }) })}` : ""}`;

  return (
    <>
      <h1>Banco de questões</h1>
      <p className="subtitulo">
        Anexe PDFs de provas e listas, guarde as questões aqui e monte simulados com elas, sem gastar IA. As questões
        geradas pela IA (simulados e quiz do dia) também entram aqui automaticamente.
      </p>

      {salvas !== undefined && (
        <p className="aviso info">
          {Number(salvas)} {Number(salvas) === 1 ? "questão salva" : "questões salvas"} no banco
          {Number(repetidas) > 0 ? ` (${repetidas} já existiam e foram ignoradas)` : ""}.
        </p>
      )}

      <section className="card">
        <h2>Importar questões de um PDF</h2>
        <ImportarQuestoes topicos={topicos} />
      </section>

      <section className="card">
        <h2>Montar simulado do banco</h2>
        {todas.length < MIN_SIMULADO_BANCO ? (
          <p className="vazio">Importe pelo menos {MIN_SIMULADO_BANCO} questões para montar um simulado.</p>
        ) : (
          <form action={montarSimuladoDoBanco} className="stack">
            <div className="row">
              <label style={{ flex: 1, minWidth: 180 }}>
                Estilo
                <select name="tipo" defaultValue={multipla >= certoErrado ? "multipla" : "certo_errado"}>
                  <option value="multipla">Múltipla escolha ({multipla})</option>
                  <option value="certo_errado">Certo ou errado ({certoErrado})</option>
                </select>
              </label>
              <label style={{ flex: 1, minWidth: 120 }}>
                Nº de questões
                <input name="quantidade" type="number" min={MIN_SIMULADO_BANCO} max={MAX_SIMULADO_BANCO} defaultValue={10} />
              </label>
            </div>
            <div className="row">
              <label style={{ flex: 1, minWidth: 200 }}>
                Prova ou material
                <select name="fonte" defaultValue="">
                  <option value="">Todos</option>
                  {fontes.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </label>
              <label style={{ flex: 1, minWidth: 200 }}>
                Tópico
                <select name="topico_id" defaultValue="">
                  <option value="">Todos</option>
                  {topicos
                    .filter((t) => comTopico.has(t.id))
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.rotulo}
                      </option>
                    ))}
                </select>
              </label>
            </div>
            <label>
              Título (opcional)
              <input name="titulo" maxLength={150} placeholder="Simulado do banco" />
            </label>
            <p className="muted">
              As questões são sorteadas entre as do banco que combinam com os filtros. Se escolher um tópico, o resultado entra nos
              seus registros de questões.
            </p>
            <button className="primario">Montar simulado</button>
          </form>
        )}
      </section>

      <section className="card">
        <h2>
          Questões no banco <span className="muted">({todas.length})</span>
        </h2>
        <form action={importarQuestoesDeSimulados} className="acoes">
          <button className="pequeno">Trazer questões dos simulados e quizzes que a IA já gerou</button>
        </form>
        {todas.length === 0 ? (
          <p className="vazio">Nenhuma questão ainda. Importe um PDF acima.</p>
        ) : (
          <>
            <form className="row" role="search">
              <label style={{ flex: 1, minWidth: 180 }}>
                Prova ou material
                <select name="fonte" defaultValue={filtroFonte ?? ""}>
                  <option value="">Todos</option>
                  {fontes.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </label>
              <label style={{ flex: 1, minWidth: 160 }}>
                Estilo
                <select name="tipo" defaultValue={filtroTipo ?? ""}>
                  <option value="">Todos</option>
                  <option value="multipla">Múltipla escolha</option>
                  <option value="certo_errado">Certo ou errado</option>
                </select>
              </label>
              <button>Filtrar</button>
            </form>

            {lista.slice(0, limite).map((q) => (
              <details key={q.id} style={{ marginTop: 8 }}>
                <summary>
                  {q.enunciado.slice(0, 110)}
                  {q.enunciado.length > 110 ? "…" : ""}{" "}
                  <span className="tag">{q.tipo === "certo_errado" ? "C/E" : "ME"}</span>
                  {q.origem === "ia" ? (
                    <span className="tag">gerada por IA</span>
                  ) : (
                    !q.gabarito_pdf && <span className="tag aviso-tag">gabarito da IA</span>
                  )}
                </summary>
                <p className="questao-enunciado">{q.enunciado}</p>
                <ul className="questao-alternativas">
                  {q.alternativas.map((a, j) => (
                    <li key={j} className={j === q.correta ? "correta" : undefined}>
                      {q.tipo === "multipla" ? `${LETRAS[j]}) ` : ""}
                      {a}
                    </li>
                  ))}
                </ul>
                <p className="muted">
                  {[q.fonte, q.topicos?.materias?.nome, q.topicos?.nome].filter(Boolean).join(" › ") || "Sem origem"}
                </p>
                <form action={excluirQuestaoBanco}>
                  <input type="hidden" name="questao_id" value={q.id} />
                  <input type="hidden" name="voltar" value={voltar} />
                  <BotaoConfirmar className="perigo pequeno" mensagem="Excluir esta questão do banco?">
                    Excluir questão
                  </BotaoConfirmar>
                </form>
              </details>
            ))}
            {lista.length > limite && (
              <p>
                <Link
                  href={`/simulados/banco?${new URLSearchParams({ ...(filtroFonte && { fonte: filtroFonte }), ...(filtroTipo && { tipo: filtroTipo }), mostrar: "tudo" })}`}
                >
                  Mostrar todas as {lista.length}
                </Link>
              </p>
            )}
          </>
        )}
      </section>
    </>
  );
}
