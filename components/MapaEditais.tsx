"use client";

import { useEffect, useRef, useState } from "react";

export type PontoMapa = {
  id: string;
  nome: string;
  local: string;
  latitude: number;
  longitude: number;
  banca?: string | null;
  cargo?: string | null;
  dataProva?: string | null;
};

// Leaflet vem de um CDN (sem pacote no projeto) e os mapas do OpenStreetMap, ambos gratuitos.
const VERSAO = "1.9.4";
const BASE = `https://cdnjs.cloudflare.com/ajax/libs/leaflet/${VERSAO}`;

type Leaflet = {
  map: (el: HTMLElement, opc?: object) => LMapa;
  tileLayer: (url: string, opc?: object) => { addTo: (m: LMapa) => void };
  circleMarker: (pos: [number, number], opc?: object) => {
    addTo: (m: LMapa) => { bindPopup: (h: string) => unknown };
    bindPopup: (h: string) => unknown;
  };
  latLngBounds: (pos: [number, number][]) => unknown;
};
type LMapa = {
  setView: (pos: [number, number], zoom: number) => void;
  fitBounds: (b: unknown, opc?: object) => void;
  remove: () => void;
};

let carregando: Promise<Leaflet> | null = null;

function carregarLeaflet(): Promise<Leaflet> {
  const w = window as unknown as { L?: Leaflet };
  if (w.L) return Promise.resolve(w.L);
  if (carregando) return carregando;
  carregando = new Promise<Leaflet>((ok, erro) => {
    if (!document.querySelector("link[data-leaflet]")) {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = `${BASE}/leaflet.min.css`;
      css.dataset.leaflet = "1";
      document.head.appendChild(css);
    }
    const js = document.createElement("script");
    js.src = `${BASE}/leaflet.min.js`;
    js.async = true;
    js.onload = () => (w.L ? ok(w.L) : erro(new Error("Leaflet não carregou")));
    js.onerror = () => erro(new Error("Leaflet não carregou"));
    document.head.appendChild(js);
  });
  carregando.catch(() => {
    carregando = null;
  });
  return carregando;
}

function escapar(t: string) {
  return t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

export default function MapaEditais({ pontos }: { pontos: PontoMapa[] }) {
  const alvo = useRef<HTMLDivElement>(null);
  const [falhou, setFalhou] = useState(false);

  useEffect(() => {
    let mapa: LMapa | null = null;
    let cancelado = false;
    carregarLeaflet()
      .then((L) => {
        if (cancelado || !alvo.current) return;
        mapa = L.map(alvo.current, { scrollWheelZoom: false });
        L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 18,
          attribution: "&copy; colaboradores do OpenStreetMap",
        }).addTo(mapa);
        const cor = getComputedStyle(document.documentElement).getPropertyValue("--acento").trim() || "#1b3fd1";
        const posicoes: [number, number][] = [];
        for (const p of pontos) {
          const pos: [number, number] = [p.latitude, p.longitude];
          posicoes.push(pos);
          L.circleMarker(pos, { radius: 10, color: "#ffffff", weight: 3, fillColor: cor, fillOpacity: 1 })
            .addTo(mapa)
            .bindPopup(`<strong>${escapar(p.nome)}</strong><br>${escapar(p.local)}`);
        }
        if (posicoes.length === 1) mapa.setView(posicoes[0], 11);
        else mapa.fitBounds(L.latLngBounds(posicoes), { padding: [30, 30], maxZoom: 11 });
      })
      .catch(() => setFalhou(true));
    return () => {
      cancelado = true;
      mapa?.remove();
    };
  }, [pontos]);

  if (falhou) {
    return (
      <ul className="lista">
        {pontos.map((p) => (
          <li key={p.id}>
            <strong>{p.nome}</strong> <span className="muted">{p.local}</span>
          </li>
        ))}
      </ul>
    );
  }
  return <div ref={alvo} className="mapa-editais" role="img" aria-label="Mapa com o local de cada edital" />;
}
