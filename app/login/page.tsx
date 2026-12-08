import ArteInterativa from "@/components/ArteInterativa";
import FormLogin from "@/components/FormLogin";
import { GabaritoArte, Logo } from "@/components/Ilustracoes";

export const metadata = { title: "Entrar · Estudos para Concursos" };

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; info?: string; modo?: string }>;
}) {
  const { erro, info, modo } = await searchParams;

  return (
    <main className="entrada">
      <section className="entrada-arte">
        <span className="marca">
          <Logo />
          Estudos
        </span>
        <h1>Edital, revisões e simulados em um só caderno.</h1>
        <p>Cada tópico que você conclui agenda as próprias revisões. Você só precisa abrir e estudar.</p>
        <ArteInterativa>
          <GabaritoArte className="entrada-ilustracao" />
        </ArteInterativa>
      </section>

      <section className="entrada-form">
        <FormLogin erro={erro} info={info} modoInicial={modo === "criar" ? "criar" : "entrar"} />
      </section>
    </main>
  );
}
