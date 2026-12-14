import RelatoriosView from "@/components/RelatoriosView";
import { leituraDaCalibragem, resumirConfianca, type Confianca } from "@/lib/confianca";
import { hoje, somarDias } from "@/lib/datas";
import {
  PERIODOS,
  agregar,
  type LinhaQuestoes,
  type LinhaSessao,
  type LinhaTopico,
} from "@/lib/relatorios";
import { createClient } from "@/lib/supabase/server";

export default async function RelatoriosPage({
  searchParams,
}: {
  searchParams: Promise<{ dias?: string }>;
}) {
  const { dias: diasParam } = await searchParams;
  const pedido = Number.parseInt(diasParam ?? "", 10);
  const dias = (PERIODOS as readonly number[]).includes(pedido) ? pedido : 30;

  const supabase = await createClient();
  const dataHoje = hoje();
  const inicio = somarDias(dataHoje, -(dias - 1));

  const [sessoes, questoes, topicos] = await Promise.all([
    supabase
      .from("sessoes_estudo")
      .select("data, minutos, topicos(materias(nome))")
      .is("deleted_at", null)
      .gte("data", inicio)
      .limit(5000),
    supabase
      .from("registros_questoes")
      .select("data, total, acertos, topicos(materias(nome))")
      .is("deleted_at", null)
      .gte("data", inicio)
      .limit(5000),
    supabase.from("topicos").select("status, materias(nome)").is("deleted_at", null).limit(5000),
  ]);

  const relatorio = agregar({
    sessoes: (sessoes.data ?? []) as unknown as LinhaSessao[],
    questoes: (questoes.data ?? []) as unknown as LinhaQuestoes[],
    topicos: (topicos.data ?? []) as unknown as LinhaTopico[],
    hoje: dataHoje,
    dias,
  });

  // Calibragem: confiança marcada nos simulados do período contra o que você acertou.
  const confianca = await supabase
    .from("simulado_questoes")
    .select("correta, resposta, confianca")
    .not("confianca", "is", null)
    .not("resposta", "is", null)
    .gte("created_at", `${inicio}T00:00:00`)
    .limit(5000);
  const calibragem = confianca.error
    ? null
    : resumirConfianca(
        ((confianca.data ?? []) as { correta: number; resposta: number | null; confianca: Confianca | null }[]).map((q) => ({
          correta: q.correta,
          resposta: q.resposta,
          confianca: q.confianca,
        })),
      );

  return (
    <>
      <RelatoriosView relatorio={relatorio} dias={dias} />
      {calibragem && calibragem.informadas > 0 && (
        <section className="card">
          <h2>Calibragem da confiança</h2>
          <div className="grid quadrantes">
            <div className="stat quad-domina">
              <div className="valor">{calibragem.contagem.domina}</div>
              <div className="rotulo">acertou com certeza</div>
            </div>
            <div className="stat quad-sorte">
              <div className="valor">{calibragem.contagem.sorte}</div>
              <div className="rotulo">acertou na dúvida ou no chute</div>
            </div>
            <div className="stat quad-lacuna">
              <div className="valor">{calibragem.contagem.lacuna}</div>
              <div className="rotulo">errou sabendo que não sabia</div>
            </div>
            <div className="stat quad-perigo">
              <div className="valor">{calibragem.contagem.perigo}</div>
              <div className="rotulo">errou com certeza</div>
            </div>
          </div>
          <p className="muted" style={{ marginBottom: 0 }}>
            {leituraDaCalibragem(calibragem)}
            {calibragem.acertoComCerteza !== null && ` Quando você tem certeza, acerta ${calibragem.acertoComCerteza}%.`}
            {calibragem.acertoNaDuvida !== null && ` Na dúvida ou no chute, ${calibragem.acertoNaDuvida}%.`}
          </p>
        </section>
      )}
    </>
  );
}
