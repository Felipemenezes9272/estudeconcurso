import { cookies } from "next/headers";
import AlterarSenha from "@/components/AlterarSenha";
import Configuracoes from "@/components/Configuracoes";
import { COOKIE_PREFERENCIAS, lerPreferencias } from "@/lib/preferencias";

export const metadata = { title: "Configurações · Estudos para Concursos" };

export default async function PaginaConfiguracoes() {
  const inicial = lerPreferencias((await cookies()).get(COOKIE_PREFERENCIAS)?.value);
  return (
    <>
      <h1>Configurações</h1>
      <p className="subtitulo">Escolha o tema e como o sistema aparece para você.</p>
      <Configuracoes inicial={inicial} />
      <AlterarSenha />
    </>
  );
}
