import Link from "next/link";
import { excluirConteudo } from "@/app/actions";
import BotaoConfirmar from "@/components/BotaoConfirmar";
import ConteudoView from "@/components/ConteudoView";
import { formatarData } from "@/lib/datas";
import { ROTULO_TIPO, TIPOS, tipoConteudoValido } from "@/lib/metodos";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Biblioteca · Estudos para Concursos" };

type Linha = {
  id: string;
  titulo: string;
  texto: string;
  fontes: { titulo: string; url: string }[];
  tipo: string;
  created_at: string;
  topico_id: string;
  topicos: { nome: string; materias: { nome: string; concursos: { nome: string } | null } | null } | null;
};

export default async function BibliotecaPage({
  searchParams,
}: {
  searchParams: Promise<{ tipo?: string; q?: string }>;
}) {
  const { tipo, q } = await searchParams;
  const filtroTipo = TIPOS.includes(tipo as never) ? tipoConteudoValido(tipo) : "";
  const busca = (q ?? "").trim().slice(0, 80);

  const supabase = await createClient();
  const { data } = await supabase
    .from("conteudos_estudo")
    .select("id, titulo, texto, fontes, tipo, created_at, topico_id, topicos(nome, materias(nome, concursos(nome)))")
    .is("deleted_at", null)
    .order("created_at", { ascending: false })
    .limit(300);

  const todos = ((data ?? []) as unknown as Linha[]).filter((c) => c.topicos);
  const contagem = new Map<string, number>();
  for (const c of todos) contagem.set(c.tipo, (contagem.get(c.tipo) ?? 0) + 1);

  const minuscula = busca.toLowerCase();
  const itens = todos.filter(
    (c) =>
      (!filtroTipo || tipoConteudoValido(c.tipo) === filtroTipo) &&
      (!minuscula ||
        `${c.titulo} ${c.topicos?.nome ?? ""} ${c.topicos?.materias?.nome ?? ""}`.toLowerCase().includes(minuscula)),
  );

  const voltar = `/biblioteca${filtroTipo || busca ? `?${new URLSearchParams({ ...(filtroTipo && { tipo: filtroTipo }), ...(busca && { q: busca }) })}` : ""}`;
  const link = (t: string) => `/biblioteca?${new URLSearchParams({ ...(t && { tipo: t }), ...(busca && { q: busca }) })}`;

  return (
    <>
      <h1>Minha biblioteca</h1>
      <p className="subtitulo">Tudo o que você gerou com a IA e salvou, para estudar quando quiser.</p>

      {todos.length === 0 ? (
        <section className="card">
          <h2>Nada salvo ainda</h2>
          <p>
            Escolha um tópico e peça um material à IA: resumo, aula, mapa mental, Feynman, Cornell, macetes ou questões
            comentadas. Ao salvar, ele aparece aqui.
          </p>
          <Link href="/estudo/topico" className="destaque">
            Montar o primeiro material
          </Link>
        </section>
      ) : (
        <>
          <form className="row biblioteca-busca" role="search">
            {filtroTipo && <input type="hidden" name="tipo" value={filtroTipo} />}
            <label style={{ flex: 1, minWidth: 200 }}>
              Buscar por título, tópico ou matéria
              <input name="q" defaultValue={busca} maxLength={80} />
            </label>
            <button className="primario">Buscar</button>
          </form>

          <nav className="subabas" aria-label="Filtrar por tipo">
            <Link href={link("")} className={!filtroTipo ? "ativa" : undefined}>
              Todos ({todos.length})
            </Link>
            {TIPOS.filter((t) => contagem.get(t)).map((t) => (
              <Link key={t} href={link(t)} className={filtroTipo === t ? "ativa" : undefined}>
                {ROTULO_TIPO[t]} ({contagem.get(t)})
              </Link>
            ))}
          </nav>

          {itens.length === 0 && <p className="muted">Nenhum conteúdo com esse filtro.</p>}

          {itens.map((c) => (
            <section key={c.id} className="card">
              <details>
                <summary>
                  <strong>{c.titulo}</strong> <span className="tag">{ROTULO_TIPO[tipoConteudoValido(c.tipo)]}</span>
                  <span className="muted biblioteca-origem">
                    {[c.topicos?.materias?.concursos?.nome, c.topicos?.materias?.nome, c.topicos?.nome]
                      .filter(Boolean)
                      .join(" › ")}{" "}
                    · {formatarData(c.created_at.slice(0, 10))}
                  </span>
                </summary>
                <ConteudoView tipo={c.tipo} texto={c.texto} />
                {c.fontes.length > 0 && (
                  <ul>
                    {c.fontes.map((f) => (
                      <li key={f.url}>
                        <a href={f.url} target="_blank" rel="noopener noreferrer">
                          {f.titulo}
                        </a>
                      </li>
                    ))}
                  </ul>
                )}
                <div className="acoes">
                  <Link href={`/estudo/topico?topico=${encodeURIComponent(c.topico_id)}`} className="destaque">
                    Abrir o tópico (cartões, anotações)
                  </Link>
                  <form action={excluirConteudo}>
                    <input type="hidden" name="conteudo_id" value={c.id} />
                    <input type="hidden" name="topico_id" value={c.topico_id} />
                    <input type="hidden" name="voltar" value={voltar} />
                    <BotaoConfirmar className="perigo pequeno" mensagem="Excluir este conteúdo salvo?">
                      Excluir
                    </BotaoConfirmar>
                  </form>
                </div>
              </details>
            </section>
          ))}
        </>
      )}
    </>
  );
}
