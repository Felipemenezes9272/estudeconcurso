"use client";

import { useState } from "react";
import GerarCartoes from "@/components/GerarCartoes";

export default function GerarCartoesPorTopico({
  topicos,
  inicial,
}: {
  topicos: { id: string; rotulo: string }[];
  inicial?: string;
}) {
  const [topicoId, setTopicoId] = useState(inicial ?? "");
  const grupos = new Map<string, { id: string; nome: string }[]>();
  for (const t of topicos) {
    const [materia, ...resto] = t.rotulo.split(" › ");
    const lista = grupos.get(materia) ?? [];
    lista.push({ id: t.id, nome: resto.join(" › ") || t.rotulo });
    grupos.set(materia, lista);
  }

  return (
    <details className="card" open={Boolean(inicial)}>
      <summary>
        <strong>Gerar flashcards com IA por tópico</strong>
      </summary>
      <p className="muted">
        Escolha um tópico do edital e a IA cria os cartões. Você revisa, edita e salva só os que quiser. Confira as
        respostas antes de decorar: a IA pode errar.
      </p>
      <div className="stack">
        <label>
          Tópico
          <select value={topicoId} onChange={(e) => setTopicoId(e.target.value)}>
            <option value="" disabled>
              Escolha o tópico…
            </option>
            {[...grupos.entries()].map(([materia, lista]) => (
              <optgroup key={materia} label={materia}>
                {lista.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.nome}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {topicoId ? (
          <GerarCartoes key={topicoId} topicoId={topicoId} comFoco />
        ) : (
          <p className="vazio">Escolha um tópico para gerar os cartões.</p>
        )}
      </div>
    </details>
  );
}
