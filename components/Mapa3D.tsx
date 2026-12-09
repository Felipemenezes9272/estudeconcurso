"use client";

import { useEffect, useRef, useState } from "react";
import MapaEditais, { type PontoMapa } from "@/components/MapaEditais";

// Mapa imersivo com MapLibre GL (CDN): imagem de satélite real (Esri World Imagery), relevo 3D (AWS Terrain Tiles)
// e, como alternativa, o mapa vetorial com prédios 3D (OpenFreeMap). Tudo gratuito e sem chave.
// Se o navegador não tiver WebGL ou algo não carregar, cai no mapa plano (Leaflet).
const BASE = "https://cdn.jsdelivr.net/npm/maplibre-gl@5.0.0/dist";
const ESTILO_VETORIAL = "https://tiles.openfreemap.org/styles/liberty";
const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";

function estiloSatelite(relevo: boolean, rotulos: boolean): object {
  return {
    version: 8,
    sources: {
      satelite: {
        type: "raster",
        tiles: [`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`],
        tileSize: 256,
        maxzoom: 19,
        attribution: "Imagens © Esri, Maxar, Earthstar Geographics e a comunidade GIS",
      },
      nomes: {
        type: "raster",
        tiles: [`${ESRI}/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}`],
        tileSize: 256,
        maxzoom: 19,
      },
      relevo: {
        type: "raster-dem",
        tiles: ["https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"],
        encoding: "terrarium",
        tileSize: 256,
        maxzoom: 14,
        attribution: "Relevo: Mapzen / AWS Terrain Tiles",
      },
    },
    layers: [
      { id: "satelite", type: "raster", source: "satelite" },
      { id: "nomes", type: "raster", source: "nomes", layout: { visibility: rotulos ? "visible" : "none" } },
    ],
    ...(relevo ? { terrain: { source: "relevo", exaggeration: 1.5 } } : {}),
  };
}

type Marcador = { setLngLat: (p: [number, number]) => Marcador; setPopup: (p: unknown) => Marcador; addTo: (m: Mapa) => Marcador; remove: () => void };
type Mapa = {
  on: (ev: string, fn: () => void) => void;
  once: (ev: string, fn: () => void) => void;
  addControl: (c: unknown, pos?: string) => void;
  flyTo: (o: object) => void;
  easeTo: (o: object) => void;
  fitBounds: (b: unknown, o?: object) => void;
  getPitch: () => number;
  getBearing: () => number;
  setProjection: (p: object) => void;
  setStyle: (s: object | string, o?: object) => void;
  setTerrain: (t: object | null) => void;
  setLayoutProperty: (camada: string, prop: string, valor: unknown) => void;
  getLayer: (id: string) => unknown;
  scrollZoom: { enable: () => void; disable: () => void };
  isMoving: () => boolean;
  remove: () => void;
};
type ML = {
  Map: new (o: object) => Mapa;
  Marker: new (o?: object) => Marcador;
  Popup: new (o?: object) => { setHTML: (h: string) => unknown };
  NavigationControl: new (o?: object) => unknown;
  FullscreenControl: new () => unknown;
  LngLatBounds: new () => { extend: (p: [number, number]) => unknown };
};

let carregando: Promise<ML> | null = null;
function carregar(): Promise<ML> {
  const w = window as unknown as { maplibregl?: ML };
  if (w.maplibregl) return Promise.resolve(w.maplibregl);
  if (carregando) return carregando;
  carregando = new Promise<ML>((ok, erro) => {
    if (!document.querySelector("link[data-maplibre]")) {
      const css = document.createElement("link");
      css.rel = "stylesheet";
      css.href = `${BASE}/maplibre-gl.css`;
      css.dataset.maplibre = "1";
      document.head.appendChild(css);
    }
    const js = document.createElement("script");
    js.src = `${BASE}/maplibre-gl.js`;
    js.async = true;
    js.onload = () => (w.maplibregl ? ok(w.maplibregl) : erro(new Error("MapLibre não carregou")));
    js.onerror = () => erro(new Error("MapLibre não carregou"));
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

export default function Mapa3D({ pontos }: { pontos: PontoMapa[] }) {
  const alvo = useRef<HTMLDivElement>(null);
  const mapaRef = useRef<Mapa | null>(null);
  const girando = useRef(false);
  const [falhou, setFalhou] = useState(false);
  const [pronto, setPronto] = useState(false);
  const [em3d, setEm3d] = useState(true);
  const [globo, setGlobo] = useState(false);
  const [satelite, setSatelite] = useState(true);
  const [relevo, setRelevo] = useState(true);
  const [nomes, setNomes] = useState(true);
  const [gira, setGira] = useState(false);
  const [zoomRoda, setZoomRoda] = useState(false);

  useEffect(() => {
    let mapa: Mapa | null = null;
    const marcadores: Marcador[] = [];
    let cancelado = false;

    carregar()
      .then((ml) => {
        if (cancelado || !alvo.current) return;
        const cor = getComputedStyle(document.documentElement).getPropertyValue("--acento").trim() || "#1b3fd1";
        mapa = new ml.Map({
          container: alvo.current,
          style: estiloSatelite(true, true),
          // Começa olhando o Brasil de longe e voa até os editais quando o mapa carrega.
          center: [-52, -14],
          zoom: 3.2,
          pitch: 0,
          bearing: 0,
          maxPitch: 80,
          cooperativeGestures: true,
        });
        mapaRef.current = mapa;
        mapa.addControl(new ml.NavigationControl({ visualizePitch: true }), "top-right");
        mapa.addControl(new ml.FullscreenControl(), "top-right");

        for (const p of pontos) {
          const pino = document.createElement("button");
          pino.type = "button";
          pino.className = "pino-3d";
          pino.style.background = cor;
          pino.setAttribute("aria-label", `${p.nome}, ${p.local}`);
          pino.title = p.nome;
          const popup = new ml.Popup({ offset: 18 }).setHTML(
            `<strong>${escapar(p.nome)}</strong><br>${escapar(p.local)}`,
          );
          const m = new ml.Marker({ element: pino }).setLngLat([p.longitude, p.latitude]).setPopup(popup).addTo(mapa);
          marcadores.push(m);
        }

        const voarParaOsEditais = () => {
          if (!mapa || cancelado) return;
          if (pontos.length > 1) {
            const limites = new ml.LngLatBounds();
            for (const p of pontos) limites.extend([p.longitude, p.latitude]);
            mapa.fitBounds(limites, { padding: 80, maxZoom: 11, pitch: 60, bearing: -20, duration: 4500 });
          } else {
            mapa.flyTo({
              center: [pontos[0].longitude, pontos[0].latitude],
              zoom: 12.5,
              pitch: 65,
              bearing: -20,
              duration: 4500,
              essential: true,
            });
          }
        };
        mapa.once("load", voarParaOsEditais);

        // Rotação automática: gira devagar enquanto ligada e a pessoa não está mexendo no mapa.
        const girar = () => {
          if (!mapa || !girando.current) return;
          if (!mapa.isMoving()) mapa.easeTo({ bearing: mapa.getBearing() + 25, duration: 2500, easing: (t: number) => t });
        };
        mapa.on("moveend", girar);
        mapa.once("load", () => !cancelado && setPronto(true));
        mapa.on("error", () => {
          /* erro de uma peça de mapa não derruba a tela */
        });
      })
      .catch(() => setFalhou(true));

    return () => {
      cancelado = true;
      girando.current = false;
      marcadores.forEach((m) => m.remove());
      mapa?.remove();
      mapaRef.current = null;
    };
  }, [pontos]);

  function alternar3d() {
    const novo = !em3d;
    setEm3d(novo);
    mapaRef.current?.easeTo({ pitch: novo ? 60 : 0, bearing: novo ? -20 : 0, duration: 900 });
  }
  function alternarSatelite() {
    const novo = !satelite;
    setSatelite(novo);
    const m = mapaRef.current;
    if (!m) return;
    if (novo) m.setStyle(estiloSatelite(relevo && !globo, nomes));
    else m.setStyle(ESTILO_VETORIAL);
    // Trocar de estilo volta a projeção ao normal; reaplica o globo se estiver ligado.
    if (globo) {
      m.once("style.load", () => {
        try {
          m.setProjection({ type: "globe" });
        } catch {
          /* sem globo nesta versão */
        }
      });
    }
  }
  function alternarRelevo() {
    const novo = !relevo;
    setRelevo(novo);
    // Relevo só existe no satélite e no mapa plano (o globo não suporta relevo ainda).
    if (satelite && !globo) mapaRef.current?.setTerrain(novo ? { source: "relevo", exaggeration: 1.5 } : null);
  }
  function alternarNomes() {
    const novo = !nomes;
    setNomes(novo);
    const m = mapaRef.current;
    if (m && satelite && m.getLayer("nomes")) m.setLayoutProperty("nomes", "visibility", novo ? "visible" : "none");
  }
  function alternarGlobo() {
    const novo = !globo;
    setGlobo(novo);
    if (satelite) mapaRef.current?.setTerrain(!novo && relevo ? { source: "relevo", exaggeration: 1.5 } : null);
    try {
      mapaRef.current?.setProjection({ type: novo ? "globe" : "mercator" });
    } catch {
      /* versão sem globo: ignora */
    }
    if (novo) mapaRef.current?.easeTo({ pitch: 0, bearing: 0, zoom: 3, duration: 1200 });
  }
  function alternarGiro() {
    const novo = !gira;
    setGira(novo);
    girando.current = novo;
    const m = mapaRef.current;
    if (novo && m) m.easeTo({ bearing: m.getBearing() + 25, duration: 2500, easing: (t: number) => t });
  }
  function alternarRoda() {
    const novo = !zoomRoda;
    setZoomRoda(novo);
    // cooperativeGestures exige Ctrl + rolagem; desligar libera a rolagem direta.
    const m = mapaRef.current as unknown as { cooperativeGestures?: { enable: () => void; disable: () => void } } | null;
    if (m?.cooperativeGestures) novo ? m.cooperativeGestures.disable() : m.cooperativeGestures.enable();
  }
  function irPara(p: PontoMapa) {
    setGira(false);
    girando.current = false;
    mapaRef.current?.flyTo({
      center: [p.longitude, p.latitude],
      zoom: 15.5,
      pitch: 65,
      bearing: 30,
      speed: 0.8,
      curve: 1.6,
    });
  }

  if (falhou) return <MapaEditais pontos={pontos} />;

  return (
    <div>
      <div className="mapa3d-barra" role="toolbar" aria-label="Controles do mapa">
        <button type="button" className="pequeno" aria-pressed={satelite} onClick={alternarSatelite}>
          {satelite ? "Satélite: ligado" : "Satélite: desligado"}
        </button>
        {satelite && (
          <>
            <button type="button" className="pequeno" aria-pressed={relevo} onClick={alternarRelevo}>
              {relevo ? "Relevo 3D: ligado" : "Relevo 3D: desligado"}
            </button>
            <button type="button" className="pequeno" aria-pressed={nomes} onClick={alternarNomes}>
              {nomes ? "Nomes dos lugares: ligado" : "Nomes dos lugares: desligado"}
            </button>
          </>
        )}
        <button type="button" className="pequeno" aria-pressed={em3d} onClick={alternar3d}>
          {em3d ? "Inclinado" : "Visto de cima"}
        </button>
        <button type="button" className="pequeno" aria-pressed={gira} onClick={alternarGiro}>
          {gira ? "Parar giro" : "Girar mapa"}
        </button>
        <button type="button" className="pequeno" aria-pressed={globo} onClick={alternarGlobo}>
          {globo ? "Voltar ao mapa" : "Ver globo"}
        </button>
        <button type="button" className="pequeno" aria-pressed={zoomRoda} onClick={alternarRoda}>
          {zoomRoda ? "Zoom com a rolagem: ligado" : "Zoom com a rolagem: desligado"}
        </button>
      </div>
      <div className="mapa3d-quadro">
        <div ref={alvo} className="mapa-editais mapa3d" role="region" aria-label="Mapa de satélite em 3D com o local de cada edital" />
        {!pronto && <p className="mapa3d-carregando muted">Carregando o mapa de satélite…</p>}
      </div>
      <div className="mapa3d-lista">
        {pontos.map((p) => (
          <button key={p.id} type="button" className="pequeno" onClick={() => irPara(p)}>
            Ir para {p.nome}
          </button>
        ))}
      </div>
      <p className="muted mapa3d-dica">
        Arraste para mover, Ctrl + arrastar (ou dois dedos) para inclinar e girar. Aproxime para ver ruas e relevo em 3D. No mapa
        vetorial, os prédios aparecem em 3D.
      </p>
    </div>
  );
}
