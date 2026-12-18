import { dedupeServices, osmToPetService, type LatLng, type PetServiceDraft } from "@miaucha/shared";
import type { Pool } from "pg";

export type OsmServiceDraft = PetServiceDraft & { osmId: string };

/** Grava (ou atualiza, pelo id do OSM) os estabelecimentos importados. Devolve quantos foram gravados. */
export async function importOsmServices(pool: Pool, drafts: OsmServiceDraft[]): Promise<number> {
  for (const s of drafts) {
    await pool.query(
      `insert into pet_services (kind, name, location, address, phone, website, opening_hours, source, osm_id)
       values ($1, $2, st_setsrid(st_makepoint($3, $4), 4326)::geography, $5, $6, $7, $8, 'osm', $9)
       on conflict (osm_id) do update set kind = excluded.kind, name = excluded.name, location = excluded.location,
         address = excluded.address, phone = excluded.phone, website = excluded.website,
         opening_hours = excluded.opening_hours, updated_at = now()`,
      [s.kind, s.name, s.lng, s.lat, s.address, s.phone, s.website, s.openingHours, s.osmId],
    );
  }
  return drafts.length;
}

type OverpassElement = { type: string; id: number; lat?: number; lon?: number; center?: { lat: number; lon: number }; tags?: Record<string, string> };

/** Consulta do Overpass: tudo do setor pet num raio (em metros) do ponto. */
export function overpassQuery({ lat, lng }: LatLng, radiusMeters: number): string {
  const around = `(around:${radiusMeters},${lat},${lng})`;
  return `[out:json][timeout:120];(
    nwr${around}["amenity"="veterinary"];
    nwr${around}["amenity"="animal_shelter"];
    nwr${around}["shop"~"^(pet|pet_grooming|animal_feed|agrarian)$"];
  );out center tags;`;
}

/** Elementos do Overpass → estabelecimentos do diretório (filtrados e sem duplicados). */
export function draftsFromOverpass(elements: OverpassElement[]): OsmServiceDraft[] {
  const drafts = elements.flatMap((e) => {
    const point = e.center ? { lat: e.center.lat, lng: e.center.lon } : e.lat !== undefined && e.lon !== undefined ? { lat: e.lat, lng: e.lon } : null;
    const draft = point && osmToPetService(e.tags ?? {}, point);
    return draft ? [{ ...draft, osmId: `${e.type}/${e.id}` }] : [];
  });
  return dedupeServices(drafts);
}

type FetchLike = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

/**
 * Busca no Overpass, com novas tentativas: o servidor público vive lotado. Por isso o app nunca consulta o
 * Overpass na hora: os dados são importados para o banco por este script, de vez em quando.
 */
export async function fetchOverpass(query: string, { fetch = globalThis.fetch as FetchLike, tries = 5, wait = (ms: number) => new Promise((r) => setTimeout(r, ms)) } = {}): Promise<OverpassElement[]> {
  const endpoints = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
  let lastError = "";
  for (let attempt = 0; attempt < tries; attempt++) {
    const url = endpoints[attempt % endpoints.length];
    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "Miaucha/1.0 (projeto academico)" },
        body: `data=${encodeURIComponent(query)}`,
      });
      const text = await res.text();
      if (res.ok && text.trimStart().startsWith("{")) return (JSON.parse(text) as { elements: OverpassElement[] }).elements;
      lastError = `${url} respondeu ${res.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }
    await wait(5000 * 2 ** attempt);
  }
  throw new Error(`Overpass indisponível: ${lastError}`);
}
