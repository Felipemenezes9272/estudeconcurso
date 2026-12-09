"use client";

import { useState } from "react";
import { contarNos, type NoMapa } from "@/lib/mapa-mental";

// Mapa mental interativo: cada ramo tem uma cor, e dá para recolher e abrir os nós.
export default function MapaMental({ raiz }: { raiz: NoMapa }) {
  // O número muda a chave dos ramos, o que reinicia o estado aberto/fechado de todos de uma vez.
  const [versao, setVersao] = useState(0);
  const [tudoAberto, setTudoAberto] = useState(false);

  function alternar() {
    setTudoAberto((a) => !a);
    setVersao((v) => v + 1);
  }

  return (
    <div className="mapa-mental">
      <div className="mm-barra">
        <button type="button" className="pequeno" onClick={alternar}>
          {tudoAberto ? "Recolher ramos" : "Expandir tudo"}
        </button>
        <button type="button" className="pequeno" onClick={() => window.print()}>
          Imprimir
        </button>
        <span className="muted">{contarNos(raiz)} nós · toque em um ramo para abrir ou fechar</span>
      </div>
      <div className="mm-raiz">{raiz.titulo}</div>
      <ul className="mm-arvore" key={`${versao}-${tudoAberto}`}>
        {raiz.filhos.map((f, i) => (
          <RamoComEstado key={i} no={f} cor={i % 8} aberto={tudoAberto} />
        ))}
      </ul>
    </div>
  );
}

// Ramo de primeiro nível: começa aberto, ou segue o botão "Expandir tudo".
function RamoComEstado({ no, cor, aberto }: { no: NoMapa; cor: number; aberto: boolean }) {
  return <RamoRecursivo no={no} cor={cor} nivel={1} forcarAberto={aberto} />;
}

function RamoRecursivo({ no, cor, nivel, forcarAberto }: { no: NoMapa; cor: number; nivel: number; forcarAberto: boolean }) {
  const [aberto, setAberto] = useState(forcarAberto || nivel < 2);
  const tem = no.filhos.length > 0;
  return (
    <li className={`mm-no mm-n${Math.min(nivel, 3)}`} style={{ ["--mm" as string]: `var(--mm-${cor})` }}>
      {tem ? (
        <button type="button" className="mm-titulo" aria-expanded={aberto} onClick={() => setAberto((a) => !a)}>
          <span className="mm-seta" aria-hidden="true">
            {aberto ? "−" : "+"}
          </span>
          {no.titulo}
          {!aberto && <span className="mm-conta">{contarNos(no) - 1}</span>}
        </button>
      ) : (
        <span className="mm-titulo mm-folha">{no.titulo}</span>
      )}
      {tem && aberto && (
        <ul>
          {no.filhos.map((f, i) => (
            <RamoRecursivo key={i} no={f} cor={cor} nivel={nivel + 1} forcarAberto={forcarAberto} />
          ))}
        </ul>
      )}
    </li>
  );
}
