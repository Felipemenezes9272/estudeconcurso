import type { Metadata, Viewport } from "next";
import { cookies } from "next/headers";
import Nav from "@/components/Nav";
import PaginaAnimada from "@/components/PaginaAnimada";
import RegistrarSW from "@/components/RegistrarSW";
import SubAbas from "@/components/SubAbas";
import { carregarAvisos } from "@/lib/avisos-consulta";
import { hoje } from "@/lib/datas";
import { atributosDoTema, COOKIE_PREFERENCIAS, lerPreferencias } from "@/lib/preferencias";
import { createClient } from "@/lib/supabase/server";
import "./globals.css";

export const metadata: Metadata = {
  title: "Estudos para Concursos",
  description: "Edital, revisões e desempenho em um só lugar.",
  manifest: "/manifest.webmanifest",
  other: { google: "notranslate" },
};

export const viewport: Viewport = {
  themeColor: "#1b3fd1",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const tema = lerPreferencias((await cookies()).get(COOKIE_PREFERENCIAS)?.value);

  // Contador do sino. Qualquer falha na consulta não pode derrubar a página.
  let avisosNovos = 0;
  if (user) {
    try {
      avisosNovos = (await carregarAvisos(supabase, hoje())).naoLidos.length;
    } catch {
      avisosNovos = 0;
    }
  }

  return (
    <html lang="pt-BR" translate="no" {...atributosDoTema(tema)} suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,700;12..96,800&family=Public+Sans:wght@400;500;600;700&display=swap"
        />
      </head>
      <body>
        <RegistrarSW />
        {user ? (
          <div className="app com-lateral">
            <Nav avisos={avisosNovos} />
            <main id="conteudo" className="conteudo">
              <div className="container">
                <SubAbas />
                <PaginaAnimada>{children}</PaginaAnimada>
              </div>
            </main>
          </div>
        ) : (
          // Sem sessão (tela de login): sem menu, sem container e sem animação de página.
          children
        )}
      </body>
    </html>
  );
}
