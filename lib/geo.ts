// Cálculos do mapa dos editais: distância, dias até a prova e urgência. Funções puras e testáveis.

/** Distância em km entre dois pontos (fórmula de haversine). */
export function distanciaKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function textoDistancia(km: number): string {
  if (km < 1) return "menos de 1 km";
  if (km < 10) return `${km.toFixed(1).replace(".", ",")} km`;
  return `${Math.round(km).toLocaleString("pt-BR")} km`;
}

/** Dias entre `hoje` e a data da prova (AAAA-MM-DD). Negativo se já passou; null se não há data. */
export function diasAteProva(dataProva: string | null | undefined, hoje: Date = new Date()): number | null {
  if (!dataProva || !/^\d{4}-\d{2}-\d{2}$/.test(dataProva)) return null;
  const [a, m, d] = dataProva.split("-").map(Number);
  const prova = Date.UTC(a, m - 1, d);
  const base = Date.UTC(hoje.getFullYear(), hoje.getMonth(), hoje.getDate());
  return Math.round((prova - base) / 86_400_000);
}

export type Urgencia = "passou" | "perto" | "medio" | "longe" | "sem-data";

export function urgenciaDaProva(dias: number | null): Urgencia {
  if (dias === null) return "sem-data";
  if (dias < 0) return "passou";
  if (dias <= 30) return "perto";
  if (dias <= 90) return "medio";
  return "longe";
}

export function rotuloDias(dias: number | null): string {
  if (dias === null) return "sem data";
  if (dias < 0) return "prova passou";
  if (dias === 0) return "hoje";
  if (dias === 1) return "amanhã";
  return `${dias} dias`;
}

/** Ordem do tour: provas mais próximas primeiro; sem data e já passadas por último. */
export function ordemDoTour<T extends { dias: number | null }>(itens: T[]): T[] {
  const peso = (d: number | null) => (d === null ? 2e9 : d < 0 ? 1e9 - d : d);
  return [...itens].sort((x, y) => peso(x.dias) - peso(y.dias));
}
