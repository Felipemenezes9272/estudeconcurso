// Preferências de visualização (tema, cor, texto...). Ficam num cookie para o servidor já
// desenhar a página no tema certo, sem piscar. Este arquivo roda no servidor e no navegador.

export const COOKIE_PREFERENCIAS = "estudos-prefs";

export const MODOS = ["auto", "claro", "escuro", "leitura"] as const;
export const PALETAS = ["azul", "verde", "violeta", "grafite"] as const;
export const TEXTOS = ["normal", "grande", "maior"] as const;
export const MENUS = ["expandido", "compacto"] as const;

export type Modo = (typeof MODOS)[number];
export type Paleta = (typeof PALETAS)[number];
export type Texto = (typeof TEXTOS)[number];
export type MenuLateral = (typeof MENUS)[number];

export type Preferencias = {
  modo: Modo;
  paleta: Paleta;
  texto: Texto;
  /** Fundo quadriculado de caderno. */
  papel: boolean;
  /** Animações e transições. */
  movimento: boolean;
  menu: MenuLateral;
};

export const PREFERENCIAS_PADRAO: Preferencias = {
  modo: "auto",
  paleta: "azul",
  texto: "normal",
  papel: true,
  movimento: true,
  menu: "expandido",
};

function escolher<T extends string>(valor: string | null, opcoes: readonly T[], padrao: T): T {
  return (opcoes as readonly string[]).includes(valor ?? "") ? (valor as T) : padrao;
}

/** Lê o valor do cookie (ou nada). Qualquer coisa inválida volta ao padrão. */
export function lerPreferencias(valor?: string | null): Preferencias {
  if (!valor) return { ...PREFERENCIAS_PADRAO };
  let texto = valor;
  try {
    texto = decodeURIComponent(valor);
  } catch {
    return { ...PREFERENCIAS_PADRAO };
  }
  const p = new URLSearchParams(texto);
  return {
    modo: escolher(p.get("modo"), MODOS, PREFERENCIAS_PADRAO.modo),
    paleta: escolher(p.get("paleta"), PALETAS, PREFERENCIAS_PADRAO.paleta),
    texto: escolher(p.get("texto"), TEXTOS, PREFERENCIAS_PADRAO.texto),
    papel: p.get("papel") !== "0",
    movimento: p.get("mov") !== "0",
    menu: escolher(p.get("menu"), MENUS, PREFERENCIAS_PADRAO.menu),
  };
}

export function serializarPreferencias(p: Preferencias): string {
  const dados = new URLSearchParams({
    modo: p.modo,
    paleta: p.paleta,
    texto: p.texto,
    papel: p.papel ? "1" : "0",
    mov: p.movimento ? "1" : "0",
    menu: p.menu,
  });
  return encodeURIComponent(dados.toString());
}

/** Atributos que o layout coloca no <html>. */
export function atributosDoTema(p: Preferencias) {
  return {
    "data-modo": p.modo,
    "data-paleta": p.paleta,
    "data-texto": p.texto,
    "data-papel": p.papel ? "sim" : "nao",
    "data-mov": p.movimento ? "sim" : "nao",
    "data-menu": p.menu,
  };
}

// ---- Somente no navegador ----

export function preferenciasDoNavegador(): Preferencias {
  if (typeof document === "undefined") return { ...PREFERENCIAS_PADRAO };
  const achado = document.cookie
    .split("; ")
    .find((c) => c.startsWith(`${COOKIE_PREFERENCIAS}=`))
    ?.slice(COOKIE_PREFERENCIAS.length + 1);
  return lerPreferencias(achado);
}

/** Aplica na hora (sem recarregar) e guarda no cookie por 1 ano. */
export function aplicarPreferencias(p: Preferencias) {
  const raiz = document.documentElement;
  for (const [chave, valor] of Object.entries(atributosDoTema(p))) raiz.setAttribute(chave, valor);
  document.cookie = `${COOKIE_PREFERENCIAS}=${serializarPreferencias(p)}; path=/; max-age=31536000; SameSite=Lax`;

  // Barra do navegador no celular acompanha a cor de fundo do tema.
  requestAnimationFrame(() => {
    const fundo = getComputedStyle(raiz).getPropertyValue("--bg").trim();
    const meta = document.querySelector('meta[name="theme-color"]');
    if (fundo && meta) meta.setAttribute("content", fundo);
  });
}
