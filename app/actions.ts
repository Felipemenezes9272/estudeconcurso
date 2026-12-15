"use server";

import { geocodificar } from "@/lib/geocodificar";
import { guardarQuestoesNoBanco } from "@/lib/banco-servidor";
import { lerDiasSemana } from "@/lib/plano-prova";
import { lerConfianca, quadranteDaQuestao } from "@/lib/confianca";
import { chaveDaQuestao, limitarQuantidadeBanco, MIN_SIMULADO_BANCO, normalizarExtraidas, sortear } from "@/lib/banco-questoes";
import { lerMapaSalvo } from "@/lib/mapa-mental";
import { tipoConteudoValido } from "@/lib/metodos";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { hoje, somarDias } from "@/lib/datas";
import { normalizarEdital } from "@/lib/edital-ia";
import { tipoValido } from "@/lib/calendario";
import { normalizarSite } from "@/lib/links";
import { MIN_QUESTOES_DESEMPENHO } from "@/lib/prioridades";
import { contarAcertos } from "@/lib/simulados";
import { agendar, type Nota } from "@/lib/flashcards";
import {
  INTERVALO_REVISAO_DIFICIL,
  ajustarRevisoes,
  calcularRevisoes,
  type ResultadoRevisao,
} from "@/lib/revisoes";

function texto(formData: FormData, campo: string): string {
  return String(formData.get(campo) ?? "").trim();
}

function inteiro(formData: FormData, campo: string): number {
  return Number.parseInt(texto(formData, campo), 10);
}

function falhar(mensagem: string): never {
  throw new Error(mensagem);
}

/** Site informado no formulário: vazio vira null; endereço inválido interrompe com aviso. */
function siteDoForm(formData: FormData): string | null {
  const bruto = texto(formData, "site_url");
  if (!bruto) return null;
  const site = normalizarSite(bruto);
  if (!site) falhar("O endereço do site não é válido. Exemplo: www.banca.org.br/concurso");
  return site;
}

/** Campos de local do concurso: o texto e, se a busca achar, as coordenadas do mapa. */
async function localDoTexto(local: string) {
  const nome = local.trim().slice(0, 120);
  if (!nome) return { local: null, latitude: null, longitude: null };
  const c = await geocodificar(nome);
  return { local: nome, latitude: c?.latitude ?? null, longitude: c?.longitude ?? null };
}

// ---------- Edital ----------

export async function criarConcurso(formData: FormData) {
  const nome = texto(formData, "nome");
  if (!nome) falhar("Informe o nome do concurso.");

  const supabase = await createClient();
  const { error } = await supabase.from("concursos").insert({
    nome,
    banca: texto(formData, "banca") || null,
    cargo: texto(formData, "cargo") || null,
    data_prova: texto(formData, "data_prova") || null,
    site_url: siteDoForm(formData),
    ...(await localDoTexto(texto(formData, "local"))),
  });
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

/** Salva o edital revisado na tela de importação: concurso, matérias e tópicos. */
export async function importarEdital(formData: FormData) {
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto(formData, "dados"));
  } catch {
    falhar("Dados do edital inválidos.");
  }
  const edital = normalizarEdital(bruto);
  if (!edital.nome) falhar("Informe o nome do concurso.");
  if (edital.materias.length === 0) falhar("Inclua ao menos uma matéria.");

  const supabase = await createClient();

  const { data: concurso, error: erroConcurso } = await supabase
    .from("concursos")
    .insert({
      nome: edital.nome,
      banca: edital.banca || null,
      cargo: edital.cargo || null,
      data_prova: edital.data_prova || null,
      site_url: edital.site || null,
      ...(await localDoTexto(edital.local)),
    })
    .select("id")
    .single();
  if (erroConcurso || !concurso) falhar(erroConcurso?.message ?? "Não consegui criar o concurso.");

  for (const materia of edital.materias) {
    const { data: criada, error: erroMateria } = await supabase
      .from("materias")
      .insert({ concurso_id: concurso.id, nome: materia.nome, peso: materia.peso, dificuldade: 3 })
      .select("id")
      .single();

    let mensagem = erroMateria?.message ?? (criada ? "" : "Não consegui criar a matéria.");
    if (!mensagem && materia.topicos.length > 0) {
      const { error: erroTopicos } = await supabase
        .from("topicos")
        .insert(materia.topicos.map((nome, i) => ({ materia_id: criada!.id, nome, ordem: i })));
      mensagem = erroTopicos?.message ?? "";
    }

    if (mensagem) {
      // Desfaz: esconde o concurso incompleto (exclusão lógica) para não ficar lixo na tela.
      await supabase
        .from("concursos")
        .update({ deleted_at: new Date().toISOString() })
        .eq("id", concurso.id);
      falhar(mensagem);
    }
  }

  // Datas importantes do edital vão para o calendário. A data da prova também entra,
  // se a IA não a tiver listado entre as datas.
  const datas = [...edital.datas];
  if (edital.data_prova && !datas.some((d) => d.tipo === "prova" && d.data === edital.data_prova)) {
    datas.push({ titulo: "Prova objetiva", data: edital.data_prova, tipo: "prova" });
  }
  if (datas.length > 0) {
    const { error: erroEventos } = await supabase.from("eventos").insert(
      datas.map((d) => ({
        concurso_id: concurso.id,
        titulo: d.titulo,
        data: d.data,
        tipo: d.tipo,
        origem: "edital",
      })),
    );
    // Falha aqui (ex.: SQL do calendário não rodado) não derruba a importação: o edital já está salvo.
    if (erroEventos) console.error("Não foi possível salvar as datas do edital:", erroEventos.message);
  }

  revalidatePath("/", "layout");
  redirect("/edital");
}

export async function criarMateria(formData: FormData) {
  const nome = texto(formData, "nome");
  if (!nome) falhar("Informe o nome da matéria.");

  const peso = inteiro(formData, "peso");
  const dificuldade = inteiro(formData, "dificuldade");

  const supabase = await createClient();
  const { error } = await supabase.from("materias").insert({
    concurso_id: texto(formData, "concurso_id"),
    nome,
    peso: Number.isNaN(peso) ? 1 : peso,
    dificuldade: Number.isNaN(dificuldade) ? 3 : dificuldade,
    cargo: texto(formData, "vaga") || null,
  });
  if (error) falhar(error.message);

  revalidatePath("/edital");
}

/** Cria vários tópicos de uma vez: um por linha do campo de texto. */
export async function criarTopicos(formData: FormData) {
  const materiaId = texto(formData, "materia_id");
  const nomes = texto(formData, "nomes")
    .split("\n")
    .map((linha) => linha.trim())
    .filter(Boolean);
  if (nomes.length === 0) falhar("Informe ao menos um tópico.");

  const supabase = await createClient();

  const { count } = await supabase
    .from("topicos")
    .select("id", { count: "exact", head: true })
    .eq("materia_id", materiaId);
  const inicio = count ?? 0;

  const { error } = await supabase
    .from("topicos")
    .insert(nomes.map((nome, i) => ({ materia_id: materiaId, nome, ordem: inicio + i })));
  if (error) falhar(error.message);

  revalidatePath("/edital");
}

export async function alterarStatusTopico(formData: FormData) {
  const topicoId = texto(formData, "topico_id");
  const status = texto(formData, "status");
  if (!["nao_iniciado", "estudando", "concluido"].includes(status)) {
    falhar("Status inválido.");
  }

  const supabase = await createClient();
  const { error } = await supabase.from("topicos").update({ status }).eq("id", topicoId);
  if (error) falhar(error.message);

  // Ao concluir pela primeira vez, agenda as revisões (1, 7, 30 e 60 dias).
  if (status === "concluido") {
    const { count } = await supabase
      .from("revisoes")
      .select("id", { count: "exact", head: true })
      .eq("topico_id", topicoId)
      .is("deleted_at", null);

    if ((count ?? 0) === 0) {
      const { error: erroRevisoes } = await supabase
        .from("revisoes")
        .insert(calcularRevisoes(hoje()).map((r) => ({ topico_id: topicoId, ...r })));
      if (erroRevisoes) falhar(erroRevisoes.message);
    }
  }

  revalidatePath("/", "layout");
}

// ---------- Registros ----------

export async function registrarSessao(formData: FormData) {
  const topicoId = texto(formData, "topico_id");
  const minutos = inteiro(formData, "minutos");
  const tipo = texto(formData, "tipo");

  if (!topicoId) falhar("Escolha um tópico.");
  if (!(minutos > 0)) falhar("Informe o tempo estudado em minutos.");
  if (!["teoria", "questoes", "revisao"].includes(tipo)) falhar("Tipo inválido.");

  const supabase = await createClient();
  const { error } = await supabase.from("sessoes_estudo").insert({
    topico_id: topicoId,
    minutos,
    tipo,
    data: texto(formData, "data") || hoje(),
  });
  if (error) falhar(error.message);

  // Estudar um tópico novo o coloca "em andamento" no edital.
  await supabase
    .from("topicos")
    .update({ status: "estudando" })
    .eq("id", topicoId)
    .eq("status", "nao_iniciado");

  revalidatePath("/", "layout");
  redirect("/estudo?ok=1");
}

export async function registrarQuestoes(formData: FormData) {
  const topicoId = texto(formData, "topico_id");
  const total = inteiro(formData, "total");
  const acertos = inteiro(formData, "acertos");

  if (!topicoId) falhar("Escolha um tópico.");
  if (!(total > 0)) falhar("Informe quantas questões você fez.");
  if (!(acertos >= 0) || acertos > total) falhar("Acertos devem estar entre 0 e o total.");

  const supabase = await createClient();
  const { error } = await supabase.from("registros_questoes").insert({
    topico_id: topicoId,
    total,
    acertos,
    data: texto(formData, "data") || hoje(),
  });
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
  redirect("/questoes?ok=1");
}

// ---------- Revisões ----------

export async function concluirRevisao(formData: FormData) {
  const revisaoId = texto(formData, "revisao_id");
  const resultado = texto(formData, "resultado") as ResultadoRevisao;
  if (!["facil", "medio", "dificil"].includes(resultado)) falhar("Resultado inválido.");

  const supabase = await createClient();
  const dataFeita = hoje();

  const { data: revisao, error } = await supabase
    .from("revisoes")
    .update({ data_feita: dataFeita, resultado })
    .eq("id", revisaoId)
    .is("data_feita", null)
    .select("topico_id")
    .maybeSingle();
  if (error) falhar(error.message);

  // Revisão difícil: o tópico volta para a fila em 3 dias.
  if (revisao && resultado === "dificil") {
    const { error: erroExtra } = await supabase.from("revisoes").insert({
      topico_id: revisao.topico_id,
      intervalo_dias: INTERVALO_REVISAO_DIFICIL,
      data_prevista: somarDias(dataFeita, INTERVALO_REVISAO_DIFICIL),
    });
    if (erroExtra) falhar(erroExtra.message);
  }

  // Adapta as próximas revisões ao resultado (fácil adia, difícil antecipa). Falha aqui não desfaz a revisão feita.
  if (revisao) {
    const [futuras, questoes] = await Promise.all([
      supabase
        .from("revisoes")
        .select("id, data_prevista, intervalo_dias")
        .eq("topico_id", revisao.topico_id)
        .is("data_feita", null)
        .is("deleted_at", null)
        .gt("data_prevista", dataFeita),
      supabase
        .from("registros_questoes")
        .select("total, acertos")
        .eq("topico_id", revisao.topico_id)
        .is("deleted_at", null),
    ]);
    const lista = (questoes.data ?? []) as { total: number; acertos: number }[];
    const total = lista.reduce((s, q) => s + q.total, 0);
    const acertos = lista.reduce((s, q) => s + q.acertos, 0);
    const taxa = total >= MIN_QUESTOES_DESEMPENHO ? Math.round((acertos / total) * 100) : null;

    // A revisão extra de 3 dias (se houve) não entra no ajuste: só as agendadas por intervalo.
    const alvo = ((futuras.data ?? []) as { id: string; data_prevista: string; intervalo_dias: number }[]).filter(
      (r) => r.intervalo_dias !== INTERVALO_REVISAO_DIFICIL,
    );
    for (const ajuste of ajustarRevisoes(resultado, dataFeita, alvo, taxa)) {
      await supabase.from("revisoes").update({ data_prevista: ajuste.data_prevista }).eq("id", ajuste.id);
    }
  }

  revalidatePath("/", "layout");
}

// ---------- Sessão ----------

export async function sair() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

// ---------- Caderno de erros ----------

export async function registrarErro(formData: FormData) {
  const topicoId = texto(formData, "topico_id");
  const enunciado = texto(formData, "enunciado");
  const motivo = texto(formData, "motivo");

  if (!topicoId) falhar("Escolha um tópico.");
  if (!enunciado) falhar("Descreva ou identifique a questão.");
  if (!["desatencao", "lacuna", "pegadinha"].includes(motivo)) falhar("Motivo inválido.");

  const anotacao = texto(formData, "anotacao");
  const supabase = await createClient();
  const { error } = await supabase.from("erros").insert({
    topico_id: topicoId,
    enunciado,
    motivo,
    anotacao: anotacao || null,
    data: texto(formData, "data") || hoje(),
  });
  if (error) falhar(error.message);

  // Erro vira revisão (em 2 dias) e, havendo anotação, um flashcard. O erro já está salvo:
  // se algo aqui falhar, só avisamos que o extra não foi criado.
  let criouRevisao = false;
  let criouCartao = false;
  if (texto(formData, "gerar_extras") === "1") {
    const limite = somarDias(hoje(), 2);
    const { count } = await supabase
      .from("revisoes")
      .select("id", { count: "exact", head: true })
      .eq("topico_id", topicoId)
      .is("data_feita", null)
      .is("deleted_at", null)
      .lte("data_prevista", limite);
    if ((count ?? 0) === 0) {
      const { error: erroRevisao } = await supabase
        .from("revisoes")
        .insert({ topico_id: topicoId, intervalo_dias: 2, data_prevista: limite });
      criouRevisao = !erroRevisao;
    }
    if (anotacao) {
      const { error: erroCartao } = await supabase
        .from("flashcards")
        .insert({ topico_id: topicoId, frente: enunciado.slice(0, 500), verso: anotacao.slice(0, 1000) });
      criouCartao = !erroCartao;
    }
  }

  revalidatePath("/", "layout");
  redirect(`/erros?ok=1${criouRevisao ? "&rev=1" : ""}${criouCartao ? "&cartao=1" : ""}`);
}

export async function salvarCartaoDoErro(formData: FormData) {
  const topicoId = texto(formData, "topico_id");
  const frente = texto(formData, "frente").slice(0, 500);
  const verso = texto(formData, "verso").slice(0, 1000);
  if (!topicoId) falhar("Tópico não informado.");
  if (!frente || !verso) falhar("Preencha a pergunta e a resposta.");

  const supabase = await createClient();
  const { error } = await supabase.from("flashcards").insert({ topico_id: topicoId, frente, verso });
  if (error) falhar(error.message);

  revalidatePath("/flashcards");
  redirect("/erros?ok=1&cartao=1");
}

export async function alterarStatusErro(formData: FormData) {
  const erroId = texto(formData, "erro_id");
  const status = texto(formData, "status");
  if (!["pendente", "dominado"].includes(status)) falhar("Status inválido.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("erros")
    .update({ status, ultima_revisao: status === "dominado" ? hoje() : null })
    .eq("id", erroId);
  if (error) falhar(error.message);

  revalidatePath("/erros");
}

// ---------- Flashcards ----------

export async function criarFlashcard(formData: FormData) {
  const topicoId = texto(formData, "topico_id");
  const frente = texto(formData, "frente");
  const verso = texto(formData, "verso");

  if (!topicoId) falhar("Escolha um tópico.");
  if (!frente || !verso) falhar("Preencha a pergunta e a resposta.");

  const supabase = await createClient();
  const { error } = await supabase.from("flashcards").insert({ topico_id: topicoId, frente, verso });
  if (error) falhar(error.message);

  revalidatePath("/flashcards");
  redirect(`/flashcards?ok=1&topico=${encodeURIComponent(topicoId)}`);
}

export async function avaliarFlashcard(formData: FormData) {
  const id = texto(formData, "flashcard_id");
  const nota = texto(formData, "nota") as Nota;
  if (!["errei", "dificil", "bom", "facil"].includes(nota)) falhar("Nota inválida.");

  const supabase = await createClient();
  const { data: cartao, error: erroLeitura } = await supabase
    .from("flashcards")
    .select("intervalo_dias, repeticoes, facilidade")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (erroLeitura) falhar(erroLeitura.message);
  if (!cartao) return; // cartão removido em outra aba

  const novo = agendar(
    {
      intervalo_dias: cartao.intervalo_dias,
      repeticoes: cartao.repeticoes,
      facilidade: Number(cartao.facilidade),
    },
    nota,
    hoje(),
  );

  const { error } = await supabase.from("flashcards").update(novo).eq("id", id);
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

export async function excluirFlashcard(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("flashcards")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", texto(formData, "flashcard_id"));
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

// ---------- Prioridades ----------

export async function definirIncidencia(formData: FormData) {
  const topicoId = texto(formData, "topico_id");
  const incidencia = inteiro(formData, "incidencia");
  if (!topicoId) falhar("Tópico inválido.");
  if (!(incidencia >= 1 && incidencia <= 5)) falhar("A incidência vai de 1 a 5.");

  const supabase = await createClient();
  const { error } = await supabase.from("topicos").update({ incidencia }).eq("id", topicoId);
  if (error) falhar(error.message);

  revalidatePath("/prioridades");
}

// ---------- Editar e excluir ----------
// Excluir é "lógico": a linha ganha deleted_at e some das telas, mas não é apagada do banco.
// Ao excluir um tópico (ou uma matéria/concurso inteiros), tudo que depende dele também é ocultado
// (revisões, cartões, erros, sessões e questões), para as telas e os relatórios continuarem coerentes.

type Cliente = Awaited<ReturnType<typeof createClient>>;

const agora = () => new Date().toISOString();

function dataOuHoje(formData: FormData): string {
  const d = texto(formData, "data");
  return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : hoje();
}

function notaDe1a5(formData: FormData, campo: string, rotulo: string): number {
  const n = inteiro(formData, campo);
  if (!(n >= 1 && n <= 5)) falhar(`${rotulo} deve ir de 1 a 5.`);
  return n;
}

async function ocultarDependentes(supabase: Cliente, topicoIds: string[]) {
  const tabelas = ["revisoes", "flashcards", "erros", "sessoes_estudo", "registros_questoes"] as const;
  for (let i = 0; i < topicoIds.length; i += 50) {
    const lote = topicoIds.slice(i, i + 50);
    for (const tabela of tabelas) {
      const { error } = await supabase
        .from(tabela)
        .update({ deleted_at: agora() })
        .in("topico_id", lote)
        .is("deleted_at", null);
      if (error) falhar(error.message);
    }
  }
}

async function idsDosTopicos(supabase: Cliente, materiaIds: string[]): Promise<string[]> {
  const ids: string[] = [];
  for (let i = 0; i < materiaIds.length; i += 50) {
    const { data, error } = await supabase
      .from("topicos")
      .select("id")
      .in("materia_id", materiaIds.slice(i, i + 50))
      .is("deleted_at", null);
    if (error) falhar(error.message);
    ids.push(...((data ?? []) as { id: string }[]).map((t) => t.id));
  }
  return ids;
}

async function ocultarMaterias(supabase: Cliente, materiaIds: string[]) {
  if (materiaIds.length === 0) return;
  await ocultarDependentes(supabase, await idsDosTopicos(supabase, materiaIds));
  for (let i = 0; i < materiaIds.length; i += 50) {
    const lote = materiaIds.slice(i, i + 50);
    const { error: e1 } = await supabase
      .from("topicos")
      .update({ deleted_at: agora() })
      .in("materia_id", lote)
      .is("deleted_at", null);
    if (e1) falhar(e1.message);
    const { error: e2 } = await supabase
      .from("materias")
      .update({ deleted_at: agora() })
      .in("id", lote)
      .is("deleted_at", null);
    if (e2) falhar(e2.message);
  }
}

export async function editarConcurso(formData: FormData) {
  const nome = texto(formData, "nome");
  if (!nome) falhar("Informe o nome do concurso.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("concursos")
    .update({
      nome,
      banca: texto(formData, "banca") || null,
      cargo: texto(formData, "cargo") || null,
      data_prova: texto(formData, "data_prova") || null,
      site_url: siteDoForm(formData),
      ...(await localDoTexto(texto(formData, "local"))),
    })
    .eq("id", texto(formData, "concurso_id"));
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

export async function excluirConcurso(formData: FormData) {
  const id = texto(formData, "concurso_id");
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("materias")
    .select("id")
    .eq("concurso_id", id)
    .is("deleted_at", null);
  if (error) falhar(error.message);
  await ocultarMaterias(supabase, ((data ?? []) as { id: string }[]).map((m) => m.id));

  await supabase
    .from("eventos")
    .update({ deleted_at: agora() })
    .eq("concurso_id", id)
    .is("deleted_at", null);

  const { error: erroConcurso } = await supabase
    .from("concursos")
    .update({ deleted_at: agora() })
    .eq("id", id);
  if (erroConcurso) falhar(erroConcurso.message);

  revalidatePath("/", "layout");
}

export async function editarMateria(formData: FormData) {
  const nome = texto(formData, "nome");
  if (!nome) falhar("Informe o nome da matéria.");
  const peso = notaDe1a5(formData, "peso", "O peso");
  const dificuldade = notaDe1a5(formData, "dificuldade", "A dificuldade");

  const supabase = await createClient();
  const { error } = await supabase
    .from("materias")
    .update({ nome, peso, dificuldade, cargo: texto(formData, "vaga") || null })
    .eq("id", texto(formData, "materia_id"));
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

/**
 * Foca numa vaga: esconde (exclusão lógica) as matérias das outras vagas e mantém as comuns
 * (sem vaga) e as da vaga escolhida. O cargo do concurso passa a ser o escolhido.
 */
export async function escolherVaga(formData: FormData) {
  const concursoId = texto(formData, "concurso_id");
  const vaga = texto(formData, "vaga");
  if (!vaga) falhar("Escolha a vaga.");

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("materias")
    .select("id, cargo")
    .eq("concurso_id", concursoId)
    .is("deleted_at", null)
    .not("cargo", "is", null);
  if (error) falhar(error.message);
  const outras = ((data ?? []) as { id: string; cargo: string }[])
    .filter((m) => m.cargo !== vaga)
    .map((m) => m.id);
  await ocultarMaterias(supabase, outras);

  const { error: erroCargo } = await supabase.from("concursos").update({ cargo: vaga }).eq("id", concursoId);
  if (erroCargo) falhar(erroCargo.message);

  revalidatePath("/", "layout");
}

export async function excluirMateria(formData: FormData) {
  const supabase = await createClient();
  await ocultarMaterias(supabase, [texto(formData, "materia_id")]);
  revalidatePath("/", "layout");
}

export async function editarTopico(formData: FormData) {
  const nome = texto(formData, "nome");
  if (!nome) falhar("Informe o nome do tópico.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("topicos")
    .update({ nome })
    .eq("id", texto(formData, "topico_id"));
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

export async function excluirTopico(formData: FormData) {
  const id = texto(formData, "topico_id");
  const supabase = await createClient();

  await ocultarDependentes(supabase, [id]);
  const { error } = await supabase.from("topicos").update({ deleted_at: agora() }).eq("id", id);
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

export async function editarSessao(formData: FormData) {
  const minutos = inteiro(formData, "minutos");
  const tipo = texto(formData, "tipo");
  if (!(minutos > 0)) falhar("Informe o tempo estudado em minutos.");
  if (!["teoria", "questoes", "revisao"].includes(tipo)) falhar("Tipo inválido.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("sessoes_estudo")
    .update({ minutos, tipo, data: dataOuHoje(formData) })
    .eq("id", texto(formData, "sessao_id"));
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

export async function excluirSessao(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("sessoes_estudo")
    .update({ deleted_at: agora() })
    .eq("id", texto(formData, "sessao_id"));
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

export async function editarRegistroQuestoes(formData: FormData) {
  const total = inteiro(formData, "total");
  const acertos = inteiro(formData, "acertos");
  if (!(total > 0)) falhar("Informe quantas questões você fez.");
  if (!(acertos >= 0) || acertos > total) falhar("Acertos devem estar entre 0 e o total.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("registros_questoes")
    .update({ total, acertos, data: dataOuHoje(formData) })
    .eq("id", texto(formData, "registro_id"));
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

export async function excluirRegistroQuestoes(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("registros_questoes")
    .update({ deleted_at: agora() })
    .eq("id", texto(formData, "registro_id"));
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

export async function excluirRevisao(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("revisoes")
    .update({ deleted_at: agora() })
    .eq("id", texto(formData, "revisao_id"));
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

export async function editarErro(formData: FormData) {
  const enunciado = texto(formData, "enunciado");
  const motivo = texto(formData, "motivo");
  if (!enunciado) falhar("Descreva a questão.");
  if (!["desatencao", "lacuna", "pegadinha"].includes(motivo)) falhar("Motivo inválido.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("erros")
    .update({ enunciado, motivo, anotacao: texto(formData, "anotacao") || null })
    .eq("id", texto(formData, "erro_id"));
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

export async function excluirErro(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("erros")
    .update({ deleted_at: agora() })
    .eq("id", texto(formData, "erro_id"));
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

export async function editarFlashcard(formData: FormData) {
  const frente = texto(formData, "frente");
  const verso = texto(formData, "verso");
  if (!frente || !verso) falhar("Preencha a pergunta e a resposta.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("flashcards")
    .update({ frente, verso })
    .eq("id", texto(formData, "flashcard_id"));
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

// ---------- Simulados ----------

export async function finalizarSimulado(formData: FormData) {
  const id = texto(formData, "simulado_id");
  const supabase = await createClient();

  const { data: simulado, error } = await supabase
    .from("simulados")
    .select("id, titulo, topico_id, finalizado_em")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (error) falhar(error.message);
  if (!simulado) falhar("Simulado não encontrado.");
  if (simulado.finalizado_em) redirect(`/simulados/${id}`); // já corrigido (ex.: duplo clique)

  const { data: lista, error: erroQuestoes } = await supabase
    .from("simulado_questoes")
    .select("id, enunciado, correta, alternativas")
    .eq("simulado_id", id)
    .order("ordem");
  if (erroQuestoes) falhar(erroQuestoes.message);
  const questoes = (lista ?? []) as { id: string; enunciado: string; correta: number; alternativas: string[] }[];

  // Respostas vêm como r_<id da questão> = índice da alternativa; em branco = sem resposta.
  const respostas = questoes.map((q) => {
    const bruto = formData.get(`r_${q.id}`);
    if (bruto === null || bruto === "") return null;
    const n = Number.parseInt(String(bruto), 10);
    return Number.isInteger(n) && n >= 0 && n < q.alternativas.length ? n : null;
  });

  // Confiança marcada antes de responder: c_<id da questão> = 0 (chutei), 1 (em dúvida) ou 2 (certeza).
  const confiancas = questoes.map((q) => lerConfianca(formData.get(`c_${q.id}`)));

  for (let i = 0; i < questoes.length; i++) {
    const { error: erroResposta } = await supabase
      .from("simulado_questoes")
      .update({ resposta: respostas[i], confianca: confiancas[i] })
      .eq("id", questoes[i].id);
    if (erroResposta) falhar(erroResposta.message);
  }

  // Errou com certeza = conceito mal fixado: vai para o caderno de erros do tópico (se o simulado tiver tópico).
  if (simulado.topico_id) {
    const perigosas = questoes.filter(
      (q, i) => quadranteDaQuestao({ correta: q.correta, resposta: respostas[i], confianca: confiancas[i] }) === "perigo",
    );
    if (perigosas.length > 0) {
      await supabase.from("erros").insert(
        perigosas.map((q) => ({
          topico_id: simulado.topico_id,
          data: hoje(),
          enunciado: q.enunciado.slice(0, 600),
          motivo: "lacuna",
          anotacao: `Errou com certeza no simulado "${simulado.titulo}". Resposta certa: ${q.alternativas[q.correta] ?? ""}`.slice(0, 500),
        })),
      );
    }
  }

  const acertos = contarAcertos(questoes, respostas);
  const { error: erroFinal } = await supabase
    .from("simulados")
    .update({ acertos, finalizado_em: agora() })
    .eq("id", id);
  if (erroFinal) falhar(erroFinal.message);

  // Com tópico vinculado, o resultado também entra nos registros de questões (relatórios e prioridades).
  if (simulado.topico_id && questoes.length > 0) {
    await supabase.from("registros_questoes").insert({
      topico_id: simulado.topico_id,
      total: questoes.length,
      acertos,
      data: hoje(),
    });
  }

  revalidatePath("/", "layout");
  redirect(`/simulados/${id}`);
}

export async function refazerSimulado(formData: FormData) {
  const id = texto(formData, "simulado_id");
  const supabase = await createClient();

  const { error: e1 } = await supabase
    .from("simulado_questoes")
    .update({ resposta: null, confianca: null })
    .eq("simulado_id", id);
  if (e1) falhar(e1.message);
  const { error: e2 } = await supabase
    .from("simulados")
    .update({ acertos: null, finalizado_em: null })
    .eq("id", id);
  if (e2) falhar(e2.message);

  revalidatePath("/", "layout");
  redirect(`/simulados/${id}`);
}

export async function excluirSimulado(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("simulados")
    .update({ deleted_at: agora() })
    .eq("id", texto(formData, "simulado_id"));
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
  redirect("/simulados");
}

// ---------- Calendário ----------

function dadosDoEvento(formData: FormData) {
  const titulo = texto(formData, "titulo");
  const data = texto(formData, "data");
  if (!titulo) falhar("Informe o título do evento.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) falhar("Informe uma data válida.");

  return {
    titulo,
    data,
    tipo: tipoValido(texto(formData, "tipo")),
    observacao: texto(formData, "observacao") || null,
  };
}

export async function criarEvento(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("eventos")
    .insert({ ...dadosDoEvento(formData), concurso_id: texto(formData, "concurso_id") || null });
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

export async function editarEvento(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("eventos")
    .update({ ...dadosDoEvento(formData), concurso_id: texto(formData, "concurso_id") || null })
    .eq("id", texto(formData, "evento_id"));
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

export async function excluirEvento(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("eventos")
    .update({ deleted_at: agora() })
    .eq("id", texto(formData, "evento_id"));
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

// ---------- Avisos ----------

export async function marcarAvisoLido(formData: FormData) {
  const chave = texto(formData, "chave");
  if (!chave || chave.length > 200) falhar("Aviso inválido.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("avisos_lidos")
    .upsert({ chave }, { onConflict: "user_id,chave", ignoreDuplicates: true });
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

export async function marcarTodosAvisosLidos(formData: FormData) {
  let chaves: unknown;
  try {
    chaves = JSON.parse(texto(formData, "chaves"));
  } catch {
    falhar("Avisos inválidos.");
  }
  const lista = (Array.isArray(chaves) ? chaves : [])
    .filter((c): c is string => typeof c === "string" && c.length > 0 && c.length <= 200)
    .slice(0, 100);
  if (lista.length === 0) return;

  const supabase = await createClient();
  const { error } = await supabase
    .from("avisos_lidos")
    .upsert(lista.map((chave) => ({ chave })), { onConflict: "user_id,chave", ignoreDuplicates: true });
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
}

// ---------- Central de estudo ----------

export async function definirMeta(formData: FormData) {
  const minutos = inteiro(formData, "minutos_dia");
  if (!(minutos >= 10 && minutos <= 1440)) falhar("A meta deve ficar entre 10 e 1440 minutos.");

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) falhar("Faça login para continuar.");

  const { error } = await supabase
    .from("metas_estudo")
    .upsert({ user_id: auth.user.id, minutos_dia: minutos, updated_at: new Date().toISOString() }, { onConflict: "user_id" });
  if (error) falhar(error.message);

  revalidatePath("/estudo");
  redirect("/estudo?ok=meta");
}

export async function salvarAnotacao(formData: FormData) {
  const topicoId = texto(formData, "topico_id");
  if (!topicoId) falhar("Tópico não informado.");
  const conteudo = String(formData.get("texto") ?? "").slice(0, 10000);

  const supabase = await createClient();
  const { error } = await supabase
    .from("anotacoes_topico")
    .upsert({ topico_id: topicoId, texto: conteudo, updated_at: new Date().toISOString() }, { onConflict: "topico_id" });
  if (error) falhar(error.message);

  revalidatePath("/estudo/topico");
  redirect(`/estudo/topico?topico=${encodeURIComponent(topicoId)}&ok=1`);
}

// ---------- Conteúdos pesquisados pela IA ----------

export async function salvarConteudo(formData: FormData) {
  const topicoId = texto(formData, "topico_id");
  const titulo = texto(formData, "titulo").slice(0, 200);
  const conteudo = String(formData.get("texto") ?? "").trim().slice(0, 20000);
  if (!topicoId || !conteudo) falhar("Não há conteúdo para salvar.");
  const tipo = tipoConteudoValido(texto(formData, "tipo"));
  if (tipo === "mapa" && !lerMapaSalvo(conteudo)) falhar("O mapa mental está inválido. Gere de novo.");

  let fontes: { titulo: string; url: string }[] = [];
  try {
    const bruto: unknown = JSON.parse(texto(formData, "fontes") || "[]");
    if (Array.isArray(bruto)) {
      fontes = bruto
        .filter(
          (f): f is { titulo: string; url: string } =>
            !!f && typeof f.titulo === "string" && typeof f.url === "string" && /^https?:\/\//.test(f.url),
        )
        .slice(0, 8)
        .map((f) => ({ titulo: f.titulo.slice(0, 150), url: f.url.slice(0, 2000) }));
    }
  } catch {
    // fontes inválidas: salva só o texto
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("conteudos_estudo")
    .insert({ topico_id: topicoId, titulo: titulo || "Conteúdo", texto: conteudo, fontes, tipo });
  if (error) falhar(error.message);

  revalidatePath("/estudo/topico");
  revalidatePath("/biblioteca");
  redirect(`/estudo/topico?topico=${encodeURIComponent(topicoId)}&ok=conteudo`);
}

export async function excluirConteudo(formData: FormData) {
  const id = texto(formData, "conteudo_id");
  const topicoId = texto(formData, "topico_id");
  const supabase = await createClient();
  const { error } = await supabase
    .from("conteudos_estudo")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", id);
  if (error) falhar(error.message);

  revalidatePath("/estudo/topico");
  revalidatePath("/biblioteca");
  const voltar = texto(formData, "voltar");
  redirect(voltar.startsWith("/biblioteca") ? voltar : `/estudo/topico?topico=${encodeURIComponent(topicoId)}`);
}

export async function criarFlashcardsEmLote(formData: FormData) {
  const topicoId = texto(formData, "topico_id");
  if (!topicoId) falhar("Tópico não informado.");

  let bruto: unknown;
  try {
    bruto = JSON.parse(texto(formData, "cartoes"));
  } catch {
    falhar("Cartões inválidos.");
  }
  const cartoes = (Array.isArray(bruto) ? bruto : [])
    .map((c) => ({
      frente: typeof c?.frente === "string" ? c.frente.trim().slice(0, 500) : "",
      verso: typeof c?.verso === "string" ? c.verso.trim().slice(0, 1000) : "",
    }))
    .filter((c) => c.frente && c.verso)
    .slice(0, 20);
  if (cartoes.length === 0) falhar("Escolha ao menos um cartão.");

  const supabase = await createClient();
  const { error } = await supabase
    .from("flashcards")
    .insert(cartoes.map((c) => ({ topico_id: topicoId, frente: c.frente, verso: c.verso })));
  if (error) falhar(error.message);

  revalidatePath("/flashcards");
  redirect(`/estudo/topico?topico=${encodeURIComponent(topicoId)}&ok=cartoes&n=${cartoes.length}`);
}

// ---------- Arena de Cartões (jogo) ----------

/** Guarda o resultado de uma partida. Chamada pelo jogo ao terminar; devolve se salvou (o jogo segue mesmo se falhar). */
export async function salvarPartida(dados: {
  pontos: number;
  acertos: number;
  total: number;
  melhorCombo: number;
}): Promise<{ ok: boolean }> {
  const limitar = (n: number, max: number) => Math.max(0, Math.min(max, Math.floor(Number(n) || 0)));
  const total = limitar(dados.total, 200);
  const supabase = await createClient();
  const { error } = await supabase.from("jogo_partidas").insert({
    pontos: limitar(dados.pontos, 100000),
    acertos: Math.min(limitar(dados.acertos, 200), total),
    total,
    melhor_combo: limitar(dados.melhorCombo, 200),
  });
  if (error) {
    console.error("Não foi possível salvar a partida:", error.message);
    return { ok: false };
  }
  revalidatePath("/jogo");
  return { ok: true };
}

// ---------- Banco de questões ----------

export async function salvarQuestoesBanco(formData: FormData) {
  let bruto: unknown;
  try {
    bruto = JSON.parse(String(formData.get("questoes") ?? "[]"));
  } catch {
    falhar("Questões inválidas.");
  }
  const { questoes } = normalizarExtraidas({ questoes: bruto }, 60);
  if (questoes.length === 0) falhar("Nenhuma questão válida para salvar.");

  const fonte = texto(formData, "fonte").slice(0, 150) || null;
  const topicoId = texto(formData, "topico_id") || null;
  const supabase = await createClient();

  // Evita salvar de novo uma questão que já está no banco.
  const { data: existentes } = await supabase
    .from("banco_questoes")
    .select("chave")
    .is("deleted_at", null)
    .limit(20000);
  const jaTem = new Set(((existentes ?? []) as { chave: string }[]).map((e) => e.chave));
  const novas = questoes.filter((q) => !jaTem.has(chaveDaQuestao(q.enunciado)));

  if (novas.length > 0) {
    const { error } = await supabase.from("banco_questoes").insert(
      novas.map((q) => ({
        topico_id: topicoId,
        fonte,
        tipo: q.tipo,
        enunciado: q.enunciado,
        alternativas: q.alternativas,
        correta: q.correta,
        gabarito_pdf: q.gabaritoPdf,
        explicacao: q.explicacao || null,
        chave: chaveDaQuestao(q.enunciado),
      })),
    );
    if (error) falhar(error.message);
  }

  revalidatePath("/simulados/banco");
  redirect(`/simulados/banco?salvas=${novas.length}&repetidas=${questoes.length - novas.length}`);
}

export async function excluirQuestaoBanco(formData: FormData) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("banco_questoes")
    .update({ deleted_at: new Date().toISOString() })
    .eq("id", texto(formData, "questao_id"));
  if (error) falhar(error.message);
  revalidatePath("/simulados/banco");
  const voltar = texto(formData, "voltar");
  redirect(voltar.startsWith("/simulados/banco") ? voltar : "/simulados/banco");
}

/** Monta um simulado sorteando questões do banco (sem usar IA). */
export async function montarSimuladoDoBanco(formData: FormData) {
  const tipo = texto(formData, "tipo") === "certo_errado" ? "certo_errado" : "multipla";
  const quantidade = limitarQuantidadeBanco(formData.get("quantidade"));
  const topicoId = texto(formData, "topico_id");
  const fonte = texto(formData, "fonte");
  const titulo = texto(formData, "titulo").slice(0, 150);

  const supabase = await createClient();
  let consulta = supabase
    .from("banco_questoes")
    .select("id, enunciado, alternativas, correta, explicacao")
    .is("deleted_at", null)
    .eq("tipo", tipo)
    .limit(5000);
  if (topicoId) consulta = consulta.eq("topico_id", topicoId);
  if (fonte) consulta = consulta.eq("fonte", fonte);
  const { data, error } = await consulta;
  if (error) falhar(error.message);

  const disponiveis = (data ?? []) as {
    id: string;
    enunciado: string;
    alternativas: string[];
    correta: number;
    explicacao: string | null;
  }[];
  if (disponiveis.length < MIN_SIMULADO_BANCO) {
    falhar(
      `Só há ${disponiveis.length} ${disponiveis.length === 1 ? "questão" : "questões"} no banco com esses filtros; são necessárias pelo menos ${MIN_SIMULADO_BANCO}.`,
    );
  }
  const escolhidas = sortear(disponiveis, quantidade);

  const { data: simulado, error: erroSimulado } = await supabase
    .from("simulados")
    .insert({
      titulo: titulo || `Simulado do banco (${escolhidas.length} questões)`,
      topico_id: topicoId || null,
      tipo,
      total: escolhidas.length,
    })
    .select("id")
    .single();
  if (erroSimulado || !simulado) falhar(erroSimulado?.message ?? "Não consegui criar o simulado.");

  const { error: erroQuestoes } = await supabase.from("simulado_questoes").insert(
    escolhidas.map((q, i) => ({
      simulado_id: simulado.id,
      ordem: i,
      enunciado: q.enunciado,
      alternativas: q.alternativas,
      correta: q.correta,
      explicacao: q.explicacao,
    })),
  );
  if (erroQuestoes) {
    await supabase.from("simulados").delete().eq("id", simulado.id);
    falhar(erroQuestoes.message);
  }

  revalidatePath("/simulados");
  redirect(`/simulados/${simulado.id}`);
}

/** Traz para o banco as questões dos simulados e quizzes que a IA já tinha gerado antes desta função existir. */
export async function importarQuestoesDeSimulados() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("simulado_questoes")
    .select("enunciado, alternativas, correta, explicacao, simulados(titulo, tipo, topico_id, deleted_at)")
    .limit(5000);
  if (error) falhar(error.message);

  type Linha = {
    enunciado: string;
    alternativas: string[];
    correta: number;
    explicacao: string | null;
    simulados: { titulo: string; tipo: "multipla" | "certo_errado"; topico_id: string | null; deleted_at: string | null } | null;
  };
  let novas = 0;
  const grupos = new Map<string, { tipo: "multipla" | "certo_errado"; fonte: string; topicoId: string | null; itens: Linha[] }>();
  for (const l of (data ?? []) as unknown as Linha[]) {
    if (!l.simulados || l.simulados.deleted_at) continue;
    const chave = `${l.simulados.tipo}|${l.simulados.titulo}|${l.simulados.topico_id ?? ""}`;
    const g = grupos.get(chave) ?? { tipo: l.simulados.tipo, fonte: l.simulados.titulo, topicoId: l.simulados.topico_id, itens: [] };
    g.itens.push(l);
    grupos.set(chave, g);
  }
  for (const g of grupos.values()) {
    novas += await guardarQuestoesNoBanco(supabase, g.itens, { tipo: g.tipo, fonte: g.fonte, topicoId: g.topicoId });
  }

  revalidatePath("/simulados/banco");
  redirect(`/simulados/banco?salvas=${novas}&repetidas=0`);
}

// ---------- Plano de estudo até a prova ----------

export async function salvarPlanoProva(formData: FormData) {
  const concursoId = texto(formData, "concurso_id");
  if (!concursoId) falhar("Escolha o concurso.");
  const dataProva = texto(formData, "data_prova");
  if (dataProva && !/^\d{4}-\d{2}-\d{2}$/.test(dataProva)) falhar("Informe uma data de prova válida.");

  const dias = lerDiasSemana(formData.getAll("dias"));
  if (dias.length === 0) falhar("Marque pelo menos um dia da semana para estudar.");
  const minutos = inteiro(formData, "minutos_dia");
  if (!(minutos >= 15 && minutos <= 960)) falhar("O tempo por dia deve ficar entre 15 e 960 minutos.");
  const margem = inteiro(formData, "margem_final");
  if (!(margem >= 0 && margem <= 60)) falhar("A revisão final deve ter entre 0 e 60 dias.");

  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) falhar("Faça login para continuar.");

  if (dataProva) {
    const { error } = await supabase.from("concursos").update({ data_prova: dataProva }).eq("id", concursoId);
    if (error) falhar(error.message);
  }
  const { error } = await supabase.from("planos_prova").upsert(
    {
      user_id: auth.user.id,
      concurso_id: concursoId,
      dias_semana: dias,
      minutos_dia: minutos,
      margem_final: margem,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "concurso_id" },
  );
  if (error) falhar(error.message);

  revalidatePath("/", "layout");
  redirect(`/estudo/plano?concurso=${encodeURIComponent(concursoId)}&ok=1`);
}
