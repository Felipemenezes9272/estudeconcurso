"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import MapaEditais, { type PontoMapa } from "@/components/MapaEditais";
import { distanciaKm, diasAteProva, ordemDoTour, rotuloDias, textoDistancia, urgenciaDaProva, type Urgencia } from "@/lib/geo";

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

type LngLat = [number, number];
type Marcador = { setLngLat: (p: LngLat) => Marcador; addTo: (m: Mapa) => Marcador; remove: () => void };
type Janela = { setLngLat: (p: LngLat) => Janela; setHTML: (h: string) => Janela; addTo: (m: Mapa) => Janela; remove: () => void; on: (ev: string, fn: () => void) => Janela };
type Limites = { extend: (p: LngLat) => Limites };
type Mapa = {
  on: (ev: string, fn: () => void) => void;
  once: (ev: string, fn: () => void) => void;
  addControl: (c: unknown, pos?: string) => void;
  flyTo: (o: object) => void;
  easeTo: (o: object) => void;
  stop: () => void;
  resize: () => void;
  fitBounds: (b: Limites, o?: object) => void;
  getPitch: () => number;
  getBearing: () => number;
  setProjection: (p: object) => void;
  setStyle: (s: object | string, o?: object) => void;
  setTerrain: (t: object | null) => void;
  setLayoutProperty: (camada: string, prop: string, valor: unknown) => void;
  getLayer: (id: string) => unknown;
  isMoving: () => boolean;
  remove: () => void;
};
type ML = {
  Map: new (o: object) => Mapa;
  Marker: new (o?: object) => Marcador;
  Popup: new (o?: object) => Janela;
  NavigationControl: new (o?: object) => unknown;
  ScaleControl: new (o?: object) => unknown;
  LngLatBounds: new () => Limites;
};

type Item = PontoMapa & { dias: number | null; urgencia: Urgencia };

function escapar(t: string) {
  return t.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function dataBr(d: string) {
  const [a, m, dia] = d.split("-");
  return `${dia}/${m}/${a}`;
}

function htmlDoPopup(p: Item): string {
  const linhas: string[] = [];
  const meta = [p.banca, p.cargo].filter(Boolean).map((x) => escapar(String(x))).join(" · ");
  if (p.local) linhas.push(`<span class="pop-local">${escapar(p.local)}</span>`);
  if (meta) linhas.push(`<span>${meta}</span>`);
  if (p.dataProva) {
    linhas.push(
      `<span class="pop-prova pop-${p.urgencia}">Prova em ${dataBr(p.dataProva)} (${escapar(rotuloDias(p.dias))})</span>`,
    );
  }
  const id = encodeURIComponent(p.id);
  return `<div class="pop"><strong>${escapar(p.nome)}</strong>${linhas.join("")}<span class="pop-links"><a href="/edital">Abrir edital</a><a href="/estudo/plano?concurso=${id}">Plano até a prova</a></span></div>`;
}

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

const TERRENO = { source: "relevo", exaggeration: 1.5 };

export default function Mapa3D({ pontos }: { pontos: PontoMapa[] }) {
  const quadro = useRef<HTMLDivElement>(null);
  const alvo = useRef<HTMLDivElement>(null);
  const mapaRef = useRef<Mapa | null>(null);
  const mlRef = useRef<ML | null>(null);
  const janelaRef = useRef<Janela | null>(null);
  const pinos = useRef<Map<string, HTMLElement>>(new Map());
  const voceRef = useRef<Marcador | null>(null);
  const girando = useRef(false);
  const tourRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [falhou, setFalhou] = useState(false);
  const [pronto, setPronto] = useState(false);
  const [em3d, setEm3d] = useState(true);
  const [globo, setGlobo] = useState(false);
  const [satelite, setSatelite] = useState(true);
  const [relevo, setRelevo] = useState(true);
  const [nomes, setNomes] = useState(true);
  const [gira, setGira] = useState(false);
  const [zoomRoda, setZoomRoda] = useState(false);
  const [telaCheia, setTelaCheia] = useState(false);
  const [selecionado, setSelecionado] = useState<string | null>(null);
  const [touring, setTouring] = useState(false);
  const [voce, setVoce] = useState<{ latitude: number; longitude: number } | null>(null);
  const [localizando, setLocalizando] = useState(false);
  const [avisoLoc, setAvisoLoc] = useState("");

  const itens: Item[] = useMemo(
    () =>
      ordemDoTour(
        pontos.map((p) => {
          const dias = diasAteProva(p.dataProva);
          return { ...p, dias, urgencia: urgenciaDaProva(dias) };
        }),
      ),
    [pontos],
  );
  const itensRef = useRef(itens);
  itensRef.current = itens;
  // O pino que pulsa é o da prova mais próxima que ainda vai acontecer.
  const proximo = itens.find((i) => i.dias !== null && i.dias >= 0)?.id ?? null;

  const pararTour = useCallback(() => {
    if (tourRef.current) clearTimeout(tourRef.current);
    tourRef.current = null;
    setTouring(false);
  }, []);

  const pararGiro = useCallback(() => {
    girando.current = false;
    setGira(false);
  }, []);

  const focar = useCallback((item: Item, suave = false) => {
    const m = mapaRef.current;
    if (!m) return;
    setSelecionado(item.id);
    m.flyTo({
      center: [item.longitude, item.latitude],
      zoom: 14.5,
      pitch: 65,
      bearing: 25,
      speed: suave ? 0.7 : 0.9,
      curve: 1.5,
      essential: true,
    });
    const j = janelaRef.current;
    if (j) j.setLngLat([item.longitude, item.latitude]).setHTML(htmlDoPopup(item)).addTo(m);
  }, []);

  const enquadrarTodos = useCallback((duracao = 1800) => {
    const m = mapaRef.current;
    const ml = mlRef.current;
    if (!m || !ml) return;
    const lista = itensRef.current;
    janelaRef.current?.remove();
    if (lista.length === 0) return;
    if (lista.length === 1) {
      m.flyTo({ center: [lista[0].longitude, lista[0].latitude], zoom: 12.5, pitch: 60, bearing: -20, duration: duracao, essential: true });
      return;
    }
    const lim = new ml.LngLatBounds();
    for (const p of lista) lim.extend([p.longitude, p.latitude]);
    m.fitBounds(lim, { padding: 90, maxZoom: 11, pitch: 60, bearing: -20, duration: duracao });
  }, []);

  useEffect(() => {
    let mapa: Mapa | null = null;
    const marcadores: Marcador[] = [];
    const mapaDePinos = pinos.current;
    let cancelado = false;

    carregar()
      .then((ml) => {
        if (cancelado || !alvo.current) return;
        mlRef.current = ml;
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
        mapa.addControl(new ml.ScaleControl({ unit: "metric" }), "bottom-left");

        janelaRef.current = new ml.Popup({ offset: 26, closeButton: true, maxWidth: "280px", className: "popup-edital" });
        janelaRef.current.on("close", () => setSelecionado(null));

        for (const item of itensRef.current) {
          // O elemento externo fica por conta do MapLibre (ele posiciona com transform); o visual vai nos filhos.
          const pino = document.createElement("button");
          pino.type = "button";
          pino.className = `pino-mapa urg-${item.urgencia}${item.id === proximo ? " proximo" : ""}`;
          pino.setAttribute("aria-label", `${item.nome}, ${item.local}. Prova: ${rotuloDias(item.dias)}`);
          pino.title = item.nome;
          const corpo = document.createElement("span");
          corpo.className = "pino-corpo";
          pino.appendChild(corpo);
          if (item.dias !== null && item.dias >= 0) {
            const selo = document.createElement("span");
            selo.className = "pino-selo";
            selo.textContent = `${item.dias}d`;
            pino.appendChild(selo);
          }
          pino.addEventListener("click", (e) => {
            e.stopPropagation();
            pararTour();
            pararGiro();
            focar(item);
          });
          mapaDePinos.set(item.id, pino);
          marcadores.push(new ml.Marker({ element: pino, anchor: "bottom" }).setLngLat([item.longitude, item.latitude]).addTo(mapa));
        }

        mapa.once("load", () => {
          if (cancelado) return;
          setPronto(true);
          enquadrarTodos(4500);
        });

        // Rotação automática: gira devagar enquanto ligada e a pessoa não está mexendo no mapa.
        mapa.on("moveend", () => {
          if (!mapa || !girando.current) return;
          if (!mapa.isMoving()) mapa.easeTo({ bearing: mapa.getBearing() + 25, duration: 2500, easing: (t: number) => t });
        });
        mapa.on("error", () => {
          /* erro de uma peça de mapa não derruba a tela */
        });
      })
      .catch(() => setFalhou(true));

    return () => {
      cancelado = true;
      girando.current = false;
      if (tourRef.current) clearTimeout(tourRef.current);
      janelaRef.current?.remove();
      janelaRef.current = null;
      voceRef.current?.remove();
      voceRef.current = null;
      marcadores.forEach((m) => m.remove());
      mapaDePinos.clear();
      mapa?.remove();
      mapaRef.current = null;
    };
    // proximo/enquadrarTodos/focar são estáveis para o mesmo conjunto de pontos.
  }, [pontos, proximo, enquadrarTodos, focar, pararTour, pararGiro]);

  // Realça o pino selecionado.
  useEffect(() => {
    pinos.current.forEach((el, id) => el.classList.toggle("selecionado", id === selecionado));
  }, [selecionado, pronto]);

  // Marcador "Você" quando a localização é autorizada.
  useEffect(() => {
    const m = mapaRef.current;
    const ml = mlRef.current;
    voceRef.current?.remove();
    voceRef.current = null;
    if (!voce || !m || !ml) return;
    const el = document.createElement("div");
    el.className = "pino-voce";
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", "Você está aqui");
    voceRef.current = new ml.Marker({ element: el }).setLngLat([voce.longitude, voce.latitude]).addTo(m);
  }, [voce, pronto]);

  // Tela cheia: acompanha o Esc e redimensiona o mapa.
  useEffect(() => {
    const aoMudar = () => {
      setTelaCheia(document.fullscreenElement === quadro.current);
      setTimeout(() => mapaRef.current?.resize(), 80);
    };
    document.addEventListener("fullscreenchange", aoMudar);
    return () => document.removeEventListener("fullscreenchange", aoMudar);
  }, []);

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
    if (satelite && !globo) mapaRef.current?.setTerrain(novo ? TERRENO : null);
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
    pararTour();
    if (satelite) mapaRef.current?.setTerrain(!novo && relevo ? TERRENO : null);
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
    if (novo) pararTour();
    const m = mapaRef.current;
    if (novo && m) m.easeTo({ bearing: m.getBearing() + 25, duration: 2500, easing: (t: number) => t });
  }
  function alternarRoda() {
    const novo = !zoomRoda;
    setZoomRoda(novo);
    // cooperativeGestures exige Ctrl + rolagem; desligar libera a rolagem direta.
    const m = mapaRef.current as unknown as { cooperativeGestures?: { enable: () => void; disable: () => void } } | null;
    if (m?.cooperativeGestures) {
      if (novo) m.cooperativeGestures.disable();
      else m.cooperativeGestures.enable();
    }
  }
  function alternarTelaCheia() {
    const el = quadro.current;
    if (!el) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (el.requestFullscreen) void el.requestFullscreen().catch(() => undefined);
  }

  // Tour: visita cada edital (prova mais próxima primeiro), orbita um pouco e segue para o próximo.
  function iniciarTour() {
    const lista = itensRef.current;
    if (lista.length === 0) return;
    pararGiro();
    setTouring(true);
    const visitar = (i: number) => {
      const m = mapaRef.current;
      if (!m) return;
      if (i >= lista.length) {
        setTouring(false);
        tourRef.current = null;
        enquadrarTodos(2200);
        return;
      }
      focar(lista[i], true);
      tourRef.current = setTimeout(() => {
        mapaRef.current?.easeTo({ bearing: 25 + 70, duration: 4000, easing: (t: number) => t });
        tourRef.current = setTimeout(() => visitar(i + 1), 4500);
      }, 4200);
    };
    visitar(0);
  }

  function minhaLocalizacao() {
    setAvisoLoc("");
    if (!navigator.geolocation) {
      setAvisoLoc("Seu navegador não informa a localização.");
      return;
    }
    setLocalizando(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocalizando(false);
        const ponto = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
        setVoce(ponto);
        const m = mapaRef.current;
        const ml = mlRef.current;
        if (!m || !ml) return;
        pararTour();
        const lim = new ml.LngLatBounds();
        lim.extend([ponto.longitude, ponto.latitude]);
        for (const p of itensRef.current) lim.extend([p.longitude, p.latitude]);
        m.fitBounds(lim, { padding: 90, maxZoom: 12, pitch: 45, bearing: 0, duration: 2200 });
      },
      () => {
        setLocalizando(false);
        setAvisoLoc("Não foi possível pegar a sua localização. Permita o acesso no navegador e tente de novo.");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 },
    );
  }

  if (falhou) return <MapaEditais pontos={pontos} />;

  const maisProximoDeVoce = voce
    ? [...itens].sort((a, b) => distanciaKm(voce, a) - distanciaKm(voce, b))[0]?.id
    : null;

  return (
    <div ref={quadro} className={`mapa-imersivo${telaCheia ? " cheia" : ""}`}>
      <div className="mapa3d-quadro">
        <div ref={alvo} className="mapa-editais mapa3d" role="region" aria-label="Mapa de satélite em 3D com o local de cada edital" />
        {!pronto && <p className="mapa3d-carregando muted">Carregando o mapa de satélite…</p>}

        <div className="mapa-painel mapa-painel-camadas" role="toolbar" aria-label="Camadas do mapa">
          <button type="button" className="mapa-btn" aria-pressed={satelite} onClick={alternarSatelite} title="Alternar entre satélite e mapa de ruas com prédios em 3D">
            {satelite ? "Satélite" : "Ruas e prédios"}
          </button>
          {satelite && (
            <>
              <button type="button" className="mapa-btn" aria-pressed={relevo} onClick={alternarRelevo}>
                Relevo 3D
              </button>
              <button type="button" className="mapa-btn" aria-pressed={nomes} onClick={alternarNomes}>
                Nomes
              </button>
            </>
          )}
          <button type="button" className="mapa-btn" aria-pressed={globo} onClick={alternarGlobo}>
            Globo
          </button>
        </div>

        <div className="mapa-painel mapa-painel-camera" role="toolbar" aria-label="Câmera do mapa">
          <button type="button" className="mapa-btn" aria-pressed={em3d} onClick={alternar3d}>
            {em3d ? "Inclinado" : "De cima"}
          </button>
          <button type="button" className="mapa-btn" aria-pressed={gira} onClick={alternarGiro}>
            Girar
          </button>
          <button type="button" className="mapa-btn" aria-pressed={touring} onClick={touring ? pararTour : iniciarTour} disabled={itens.length === 0}>
            {touring ? "Parar tour" : "Tour dos editais"}
          </button>
          <button type="button" className="mapa-btn" aria-pressed={!!voce} onClick={minhaLocalizacao} disabled={localizando}>
            {localizando ? "Localizando…" : "Minha localização"}
          </button>
          <button type="button" className="mapa-btn" onClick={() => enquadrarTodos()}>
            Ver todos
          </button>
          <button type="button" className="mapa-btn" aria-pressed={zoomRoda} onClick={alternarRoda} title="Dar zoom só com a rolagem, sem Ctrl">
            Zoom na rolagem
          </button>
          <button type="button" className="mapa-btn" aria-pressed={telaCheia} onClick={alternarTelaCheia}>
            {telaCheia ? "Sair da tela cheia" : "Tela cheia"}
          </button>
        </div>

        <ul className="mapa-legenda" aria-label="Cores dos pinos">
          <li><span className="ponto urg-perto" />Prova em até 30 dias</li>
          <li><span className="ponto urg-medio" />Até 90 dias</li>
          <li><span className="ponto urg-longe" />Mais de 90 dias</li>
          <li><span className="ponto urg-sem-data" />Sem data</li>
        </ul>
      </div>

      {avisoLoc && (
        <p className="erro mapa-aviso" role="status">
          {avisoLoc}
        </p>
      )}

      <ul className="mapa-cartoes" aria-label="Editais no mapa">
        {itens.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              className={`mapa-cartao urg-${p.urgencia}${p.id === selecionado ? " selecionado" : ""}`}
              aria-pressed={p.id === selecionado}
              onClick={() => {
                pararTour();
                pararGiro();
                focar(p);
              }}
            >
              <span className="mapa-cartao-nome">{p.nome}</span>
              {p.local && <span className="mapa-cartao-local">{p.local}</span>}
              <span className="mapa-cartao-info">
                <span className={`mapa-chip urg-${p.urgencia}`}>{p.dias === null ? "Sem data de prova" : `Prova: ${rotuloDias(p.dias)}`}</span>
                {voce && (
                  <span className="mapa-chip neutro">
                    {textoDistancia(distanciaKm(voce, p))} de você{p.id === maisProximoDeVoce && itens.length > 1 ? " · mais perto" : ""}
                  </span>
                )}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <p className="muted mapa3d-dica">
        Arraste para mover; Ctrl + arrastar (ou dois dedos) inclina e gira. Toque em um pino ou cartão para voar até o local.
      </p>
    </div>
  );
}
