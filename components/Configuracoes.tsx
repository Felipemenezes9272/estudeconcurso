"use client";

import { useState } from "react";
import {
  aplicarPreferencias,
  MENUS,
  MODOS,
  PALETAS,
  PREFERENCIAS_PADRAO,
  TEXTOS,
  type Preferencias,
} from "@/lib/preferencias";

const MODO: Record<(typeof MODOS)[number], { nome: string; texto: string }> = {
  auto: { nome: "Automático", texto: "Segue o claro ou escuro do aparelho." },
  claro: { nome: "Claro", texto: "Fundo branco, ótimo de dia." },
  escuro: { nome: "Escuro", texto: "Menos brilho para estudar à noite." },
  leitura: { nome: "Leitura", texto: "Cor de papel e letra com serifa, para textos longos." },
};
const PALETA: Record<(typeof PALETAS)[number], string> = {
  azul: "Azul",
  verde: "Verde",
  violeta: "Violeta",
  grafite: "Grafite",
};
const TEXTO: Record<(typeof TEXTOS)[number], string> = { normal: "Normal", grande: "Grande", maior: "Maior" };
const MENU: Record<(typeof MENUS)[number], string> = { expandido: "Expandido", compacto: "Só ícones" };

function Opcoes<T extends string>({
  nome,
  valor,
  itens,
  aoMudar,
  rotulo,
  descricao,
  amostra,
}: {
  nome: string;
  valor: T;
  itens: readonly T[];
  aoMudar: (v: T) => void;
  rotulo: (v: T) => string;
  descricao?: (v: T) => string;
  amostra?: (v: T) => React.ReactNode;
}) {
  return (
    <div className="opcoes" role="radiogroup">
      {itens.map((v) => (
        <label key={v} className={`opcao${v === valor ? " marcada" : ""}`}>
          <input type="radio" name={nome} value={v} checked={v === valor} onChange={() => aoMudar(v)} />
          {amostra?.(v)}
          <span className="opcao-nome">{rotulo(v)}</span>
          {descricao && <span className="opcao-desc">{descricao(v)}</span>}
        </label>
      ))}
    </div>
  );
}

function Interruptor({
  ligado,
  aoMudar,
  titulo,
  texto,
}: {
  ligado: boolean;
  aoMudar: (v: boolean) => void;
  titulo: string;
  texto: string;
}) {
  return (
    <label className="interruptor">
      <span>
        <strong>{titulo}</strong>
        <span className="muted">{texto}</span>
      </span>
      <input type="checkbox" role="switch" checked={ligado} onChange={(e) => aoMudar(e.target.checked)} />
      <span className="trilho" aria-hidden="true" />
    </label>
  );
}

export default function Configuracoes({ inicial }: { inicial: Preferencias }) {
  const [p, setP] = useState<Preferencias>(inicial);

  function mudar(parcial: Partial<Preferencias>) {
    const novo = { ...p, ...parcial };
    setP(novo);
    aplicarPreferencias(novo);
  }

  const padrao = JSON.stringify(p) === JSON.stringify(PREFERENCIAS_PADRAO);

  return (
    <>
      <section className="card">
        <h2>Tema</h2>
        <Opcoes
          nome="modo"
          valor={p.modo}
          itens={MODOS}
          aoMudar={(modo) => mudar({ modo })}
          rotulo={(v) => MODO[v].nome}
          descricao={(v) => MODO[v].texto}
          amostra={(v) => (
            <span className={`amostra amostra-${v}`} aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
          )}
        />
      </section>

      <section className="card">
        <h2>Cor de destaque</h2>
        <Opcoes
          nome="paleta"
          valor={p.paleta}
          itens={PALETAS}
          aoMudar={(paleta) => mudar({ paleta })}
          rotulo={(v) => PALETA[v]}
          amostra={(v) => <span className={`bolinha bolinha-${v}`} aria-hidden="true" />}
        />
      </section>

      <section className="card">
        <h2>Tamanho do texto</h2>
        <Opcoes
          nome="texto"
          valor={p.texto}
          itens={TEXTOS}
          aoMudar={(texto) => mudar({ texto })}
          rotulo={(v) => TEXTO[v]}
          amostra={(v) => <span className={`letra letra-${v}`} aria-hidden="true">Aa</span>}
        />
      </section>

      <section className="card">
        <h2>Visualização</h2>
        <h3 className="sub-titulo">Menu lateral</h3>
        <Opcoes
          nome="menu"
          valor={p.menu}
          itens={MENUS}
          aoMudar={(menu) => mudar({ menu })}
          rotulo={(v) => MENU[v]}
        />
        <p className="muted nota-config">Em telas pequenas o menu abre como gaveta, pelo botão no topo.</p>
        <Interruptor
          ligado={p.papel}
          aoMudar={(papel) => mudar({ papel })}
          titulo="Fundo quadriculado"
          texto="Linhas de caderno no fundo. Desligue para um fundo liso."
        />
        <Interruptor
          ligado={p.movimento}
          aoMudar={(movimento) => mudar({ movimento })}
          titulo="Animações e transições"
          texto="Transição entre páginas e menu animado. Desligue para trocas instantâneas."
        />
      </section>

      <section className="card previa">
        <h2>Prévia</h2>
        <p>
          Assim o texto aparece com as suas escolhas. <span className="feito">Tópico concluído</span> fica grifado.
        </p>
        <div className="acoes-linha">
          <button type="button" className="primario">
            Botão principal
          </button>
          <button type="button">Botão comum</button>
          <span className="tag">Etiqueta</span>
        </div>
      </section>

      <div className="acoes-linha">
        <button type="button" disabled={padrao} onClick={() => mudar({ ...PREFERENCIAS_PADRAO })}>
          Restaurar padrão
        </button>
        <span className="muted">As escolhas ficam salvas neste aparelho.</span>
      </div>
    </>
  );
}
