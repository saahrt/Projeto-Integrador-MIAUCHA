import {
  PET_SERVICES_GEOHASH_PRECISION,
  distanceMeters,
  encodeGeohash,
  validatePetService,
  type LatLng,
  type PetService,
  type PetServiceInput,
  type PetServiceKind,
} from "@miaucha/shared";
import type { ApiSession } from "@/features/auth/apiSession";

/** Estabelecimento com a distância até quem busca (calculada no aparelho). */
export type NearbyService = PetService & { distanceMeters: number };

export type ServicesClient = {
  /** Estabelecimentos perto de `here`, do mais perto ao mais longe. `here` não sai do aparelho. */
  nearby(here: LatLng, kind?: PetServiceKind): Promise<NearbyService[]>;
  /** Indicação de um estabelecimento (cadastro básico gratuito). */
  suggest(input: PetServiceInput): Promise<PetService>;
  remove(id: string): Promise<void>;
};

function withDistance(here: LatLng, list: PetService[]): NearbyService[] {
  return list
    .map((s) => ({ ...s, distanceMeters: Math.round(distanceMeters(here, s.location)) }))
    .sort((a, b) => a.distanceMeters - b.distanceMeters);
}

export function createHttpServicesClient({ session }: { session: ApiSession }): ServicesClient {
  return {
    async nearby(here, kind) {
      // Só a célula de ~5 km vai para a API: a posição exata fica no aparelho (AL-06).
      const geohash = encodeGeohash(here.lat, here.lng, PET_SERVICES_GEOHASH_PRECISION);
      const list = await session.authed<PetService[]>("GET", `/services?geohash=${geohash}${kind ? `&kind=${kind}` : ""}`);
      return withDistance(here, list);
    },
    suggest: (input) => session.authed<PetService>("POST", "/services", input),
    remove: async (id) => void (await session.authed("DELETE", `/services/${encodeURIComponent(id)}`)),
  };
}

/** Exemplos para o modo demonstração: nomes marcados como exemplo, para ninguém confundir com um lugar real. */
function samples(here: LatLng): PetService[] {
  const at = (north: number, east: number) => ({
    lat: here.lat + north / 111_195,
    lng: here.lng + east / (111_195 * Math.cos((here.lat * Math.PI) / 180)),
  });
  const base = { address: "Endereço de exemplo", phone: null, website: null, source: "osm" as const };
  return [
    { ...base, id: "exemplo-vet", kind: "vet", name: "Clínica veterinária (exemplo)", location: at(600, 300), phone: "+55 24 0000-0000", openingHours: "24/7" },
    { ...base, id: "exemplo-pet", kind: "petshop", name: "Pet shop (exemplo)", location: at(-400, 800), openingHours: "Mo-Sa 08:00-18:00" },
    { ...base, id: "exemplo-abrigo", kind: "shelter", name: "Abrigo de animais (exemplo)", location: at(2500, -1500), openingHours: null },
    { ...base, id: "exemplo-racao", kind: "feed", name: "Casa de ração (exemplo)", location: at(-1200, -600), openingHours: "Mo-Fr 08:00-17:30; Sa 08:00-12:00" },
  ];
}

export function createMockServicesClient(): ServicesClient {
  const suggested: PetService[] = [];
  return {
    async nearby(here, kind) {
      return withDistance(here, [...samples(here), ...suggested].filter((s) => !kind || s.kind === kind));
    },
    async suggest(input) {
      const errors = Object.values(validatePetService(input));
      if (errors.length > 0) throw new Error(errors[0]);
      const created: PetService = {
        id: `indicado-${suggested.length + 1}`,
        kind: input.kind as PetServiceKind,
        name: input.name.trim(),
        location: { lat: input.lat, lng: input.lng },
        address: input.address?.trim() || null,
        phone: input.phone?.trim() || null,
        website: null,
        openingHours: null,
        source: "community",
      };
      suggested.push(created);
      return created;
    },
    async remove(id) {
      const index = suggested.findIndex((s) => s.id === id);
      if (index >= 0) suggested.splice(index, 1);
    },
  };
}
