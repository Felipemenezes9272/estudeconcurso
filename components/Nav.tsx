"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { sair } from "@/app/actions";
import { Logo } from "@/components/Ilustracoes";
import { SECOES, secaoDoCaminho, subAbaAtiva } from "@/lib/navegacao";
import { aplicarPreferencias, preferenciasDoNavegador } from "@/lib/preferencias";

function Icone({ children }: { children: React.ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

const ICONES: Record<string, React.ReactNode> = {
  painel: <path d="M3 12l9-9 9 9M5 10v10h14V10" />,
  edital: <path d="M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01" />,
  estudo: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  questoes: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9 12l2 2 4-4" />
    </>
  ),
  revisoes: <path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5" />,
  agenda: (
    <>
      <rect x="3" y="5" width="18" height="16" rx="2" />
      <path d="M8 3v4M16 3v4M3 10h18" />
    </>
  ),
};

const SINO = <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0" />;
const ENGRENAGEM = (
  <>
    <circle cx="12" cy="12" r="3" />
    <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" />
  </>
);
const SAIR = <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9" />;
const RECOLHER = <path d="M11 17l-5-5 5-5M18 17l-5-5 5-5" />;
const MENU = <path d="M4 6h16M4 12h16M4 18h16" />;
const FECHAR = <path d="M6 6l12 12M18 6L6 18" />;

// Menu lateral: seções, sub-abas da seção atual, avisos, configurações e sair.
// No celular vira uma gaveta que abre pela esquerda.
export default function Nav({ avisos = 0 }: { avisos?: number }) {
  const caminho = usePathname() ?? "";
  const atual = secaoDoCaminho(caminho);
  const [aberta, setAberta] = useState(false);
  const botaoFechar = useRef<HTMLButtonElement>(null);
  const botaoMenu = useRef<HTMLButtonElement>(null);

  // Trocar de página fecha a gaveta.
  useEffect(() => {
    setAberta(false);
  }, [caminho]);

  // Esc fecha; a gaveta aberta trava a rolagem da página e leva o foco para dentro.
  useEffect(() => {
    if (!aberta) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setAberta(false);
        botaoMenu.current?.focus();
      }
    };
    document.addEventListener("keydown", aoTeclar);
    document.body.style.overflow = "hidden";
    botaoFechar.current?.focus();
    return () => {
      document.removeEventListener("keydown", aoTeclar);
      document.body.style.overflow = "";
    };
  }, [aberta]);

  function alternarCompacto() {
    const prefs = preferenciasDoNavegador();
    aplicarPreferencias({ ...prefs, menu: prefs.menu === "compacto" ? "expandido" : "compacto" });
  }

  const sinoAtivo = caminho.startsWith("/avisos");
  const configAtivo = caminho.startsWith("/configuracoes");
  const rotuloAvisos = avisos > 0 ? `Avisos: ${avisos} ${avisos === 1 ? "novo" : "novos"}` : "Avisos";

  return (
    <>
      <a className="pular" href="#conteudo">
        Pular para o conteúdo
      </a>

      <header className="appbar">
        <button
          ref={botaoMenu}
          type="button"
          className="icone-botao"
          aria-label="Abrir menu"
          aria-expanded={aberta}
          aria-controls="lateral"
          onClick={() => setAberta(true)}
        >
          <Icone>{MENU}</Icone>
        </button>
        <span className="marca">
          <Logo />
          Estudos
        </span>
        <Link href="/avisos" className={`sino${sinoAtivo ? " ativo" : ""}`} aria-label={rotuloAvisos}>
          <Icone>{SINO}</Icone>
          {avisos > 0 && <span className="sino-numero">{avisos > 9 ? "9+" : avisos}</span>}
        </Link>
      </header>

      <div className={`veu${aberta ? " aberto" : ""}`} onClick={() => setAberta(false)} aria-hidden="true" />

      <aside id="lateral" className={`lateral${aberta ? " aberta" : ""}`} aria-label="Menu lateral">
        <div className="lateral-topo">
          <span className="marca">
            <Logo />
            <span className="rotulo-nav">Estudos</span>
          </span>
          <button
            ref={botaoFechar}
            type="button"
            className="icone-botao fechar-menu"
            aria-label="Fechar menu"
            onClick={() => setAberta(false)}
          >
            <Icone>{FECHAR}</Icone>
          </button>
        </div>

        <nav className="lateral-nav" aria-label="Principal">
          {SECOES.map((s) => {
            const ativo = atual?.id === s.id;
            return (
              <div key={s.id} className={`grupo${ativo ? " ativo" : ""}`}>
                <Link
                  href={s.href}
                  className="item"
                  title={s.rotulo}
                  aria-current={ativo && s.sub.length === 0 ? "page" : undefined}
                >
                  <Icone>{ICONES[s.id]}</Icone>
                  <span className="rotulo-nav">{s.rotulo}</span>
                </Link>
                {s.sub.length > 0 && (
                  <div className="sub-lista" data-aberta={ativo ? "sim" : "nao"}>
                    <ul className="sub-interno">
                      {s.sub.map((aba) => {
                        const ativa = ativo && subAbaAtiva(caminho, aba);
                        return (
                          <li key={aba.href}>
                            <Link
                              href={aba.href}
                              className={ativa ? "ativa" : undefined}
                              aria-current={ativa ? "page" : undefined}
                              tabIndex={ativo ? undefined : -1}
                            >
                              {aba.rotulo}
                            </Link>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        <div className="lateral-base">
          <Link
            href="/avisos"
            className={`item${sinoAtivo ? " ativo" : ""}`}
            title="Avisos"
            aria-label={rotuloAvisos}
          >
            <span className="item-icone">
              <Icone>{SINO}</Icone>
              {avisos > 0 && <span className="ponto-aviso" aria-hidden="true" />}
            </span>
            <span className="rotulo-nav">Avisos</span>
            {avisos > 0 && <span className="contador-nav">{avisos > 9 ? "9+" : avisos}</span>}
          </Link>
          <Link href="/configuracoes" className={`item${configAtivo ? " ativo" : ""}`} title="Configurações">
            <Icone>{ENGRENAGEM}</Icone>
            <span className="rotulo-nav">Configurações</span>
          </Link>
          <form action={sair}>
            <button
              className="item sair"
              title="Sair"
              onClick={() => navigator.serviceWorker?.controller?.postMessage("limpar")}
            >
              <Icone>{SAIR}</Icone>
              <span className="rotulo-nav">Sair</span>
            </button>
          </form>
          <button type="button" className="item recolher" onClick={alternarCompacto} title="Recolher ou expandir o menu">
            <Icone>{RECOLHER}</Icone>
            <span className="rotulo-nav">Recolher menu</span>
          </button>
        </div>
      </aside>
    </>
  );
}
