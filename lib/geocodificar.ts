// Transforma "Cidade, UF" em coordenadas usando o Nominatim (OpenStreetMap), que é gratuito e não pede chave.
// Uso leve (uma consulta quando o local é salvo). Qualquer falha devolve null: o concurso é salvo mesmo assim.

export type Coordenadas = { latitude: number; longitude: number };

/** Interpreta a resposta do Nominatim (lista de resultados). Separado para poder ser testado. */
export function lerResposta(json: unknown): Coordenadas | null {
  if (!Array.isArray(json) || json.length === 0) return null;
  const primeiro = json[0] as { lat?: unknown; lon?: unknown };
  const latitude = Number(primeiro.lat);
  const longitude = Number(primeiro.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (Math.abs(latitude) > 90 || Math.abs(longitude) > 180) return null;
  return { latitude, longitude };
}

export async function geocodificar(local: string): Promise<Coordenadas | null> {
  const consulta = local.trim();
  if (!consulta) return null;
  try {
    const url =
      "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=1&countrycodes=br&q=" +
      encodeURIComponent(consulta);
    const resp = await fetch(url, {
      headers: { "User-Agent": "estudos-concursos/1.0 (uso pessoal)", "Accept-Language": "pt-BR" },
      signal: AbortSignal.timeout(6000),
    });
    if (!resp.ok) return null;
    return lerResposta(await resp.json());
  } catch {
    return null;
  }
}
