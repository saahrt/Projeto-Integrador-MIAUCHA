import { distanceMeters, isValidLatLng, type LatLng } from "./geo";

/** Diretório de serviços do setor pet: tipos de estabelecimento. */
export const PET_SERVICE_KINDS = ["vet", "petshop", "shelter", "feed"] as const;
export type PetServiceKind = (typeof PET_SERVICE_KINDS)[number];

const KIND_LABELS: Record<PetServiceKind, string> = {
  vet: "Veterinária",
  petshop: "Pet shop",
  shelter: "Abrigo e ONG",
  feed: "Ração e agropecuária",
};

export function petServiceKindLabel(kind: PetServiceKind): string {
  return KIND_LABELS[kind];
}

export function isPetServiceKind(value: unknown): value is PetServiceKind {
  return typeof value === "string" && (PET_SERVICE_KINDS as readonly string[]).includes(value);
}

/**
 * O app manda à API só a célula do geohash com esta precisão (~5 km), nunca a posição exata: a distância
 * até cada estabelecimento é calculada no próprio aparelho.
 */
export const PET_SERVICES_GEOHASH_PRECISION = 5;
/** Raio da busca a partir do centro da célula. */
export const PET_SERVICES_RADIUS_KM = 25;
export const PET_SERVICES_LIMIT = 100;

/** De onde veio o registro: importado do OpenStreetMap ou indicado por um usuário. */
export type PetServiceSource = "osm" | "community";

/** Estabelecimento como a API devolve. O local é público (é o endereço de um comércio ou abrigo). */
export type PetService = {
  id: string;
  kind: PetServiceKind;
  name: string;
  location: LatLng;
  address: string | null;
  phone: string | null;
  website: string | null;
  openingHours: string | null;
  source: PetServiceSource;
};

/** Estabelecimento antes de ir para o banco (importação do OSM). */
export type PetServiceDraft = LatLng & {
  kind: PetServiceKind;
  name: string;
  address: string | null;
  phone: string | null;
  website: string | null;
  openingHours: string | null;
};

type OsmTags = Record<string, string | undefined>;

const FEED_NAME = /ra[cç](a|ã|õ|o)|agro|pet|animal/i;

function kindFromOsm(tags: OsmTags): PetServiceKind | null {
  if (tags.amenity === "veterinary") return "vet";
  if (tags.amenity === "animal_shelter") return "shelter";
  if (tags.shop === "pet" || tags.shop === "pet_grooming") return "petshop";
  if (tags.shop === "animal_feed") return "feed";
  // "agrarian" inclui loja de ferramentas e de sementes: só entra quem vende ração.
  if (tags.shop === "agrarian" && (/feed/.test(tags.agrarian ?? "") || FEED_NAME.test(tags.name ?? ""))) return "feed";
  return null;
}

const first = (value: string | undefined) => value?.split(";")[0]?.trim() || null;

/** Converte um ponto do OpenStreetMap (tags) num estabelecimento do diretório, ou null se não for do setor pet. */
export function osmToPetService(tags: OsmTags, at: LatLng): PetServiceDraft | null {
  const kind = kindFromOsm(tags);
  if (!kind) return null;
  const name = tags.name?.trim() || (kind === "shelter" ? "Abrigo de animais" : "");
  if (!name) return null;
  const street = [tags["addr:street"], first(tags["addr:housenumber"])].filter(Boolean).join(", ");
  const address = [street, tags["addr:suburb"]].filter(Boolean).join(" - ") || null;
  return {
    kind,
    name,
    lat: at.lat,
    lng: at.lng,
    address,
    phone: first(tags.phone ?? tags["contact:phone"]),
    website: first(tags.website ?? tags["contact:website"]),
    openingHours: tags.opening_hours?.trim() || null,
  };
}

const normalize = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

const filled = (s: PetServiceDraft) => [s.address, s.phone, s.website, s.openingHours].filter(Boolean).length;

/** Mesmo nome a menos desta distância: é o mesmo estabelecimento mapeado duas vezes. */
const DUPLICATE_METERS = 300;

/** Remove duplicados do OSM (mesmo nome, perto), ficando com o registro mais completo, na posição do primeiro. */
export function dedupeServices<T extends PetServiceDraft>(list: T[]): T[] {
  const kept: T[] = [];
  for (const item of list) {
    const index = kept.findIndex((k) => normalize(k.name) === normalize(item.name) && distanceMeters(k, item) < DUPLICATE_METERS);
    if (index === -1) kept.push(item);
    else if (filled(item) > filled(kept[index])) kept[index] = item;
  }
  return kept;
}

const DAY_NAMES: Record<string, string> = { Mo: "seg", Tu: "ter", We: "qua", Th: "qui", Fr: "sex", Sa: "sáb", Su: "dom" };

function hour(hhmm: string): string {
  const [h, m] = hhmm.split(":");
  return `${Number(h)}h${m === "00" ? "" : m}`;
}

function days(spec: string): string | null {
  if (spec === "Mo-Su") return "todos os dias";
  const parts = spec.split(",").map((part) => {
    const range = part.match(/^(Mo|Tu|We|Th|Fr|Sa|Su)(?:-(Mo|Tu|We|Th|Fr|Sa|Su))?$/);
    if (!range) return null;
    return range[2] ? `${DAY_NAMES[range[1]]} a ${DAY_NAMES[range[2]]}` : DAY_NAMES[range[1]];
  });
  return parts.every(Boolean) ? parts.join(", ") : null;
}

/** Horário do OSM ("Mo-Sa 08:00-18:00") em português. Formato que não reconhece volta como veio. */
export function formatOpeningHours(raw: string): string {
  const value = raw.trim();
  if (value === "24/7") return "24 horas";
  const rules = value.split(";").map((rule) => {
    const match = rule.trim().match(/^([A-Za-z,-]+) (\d{2}:\d{2})-(\d{2}:\d{2})$/);
    const when = match && days(match[1]);
    return when ? `${when}, ${hour(match[2])} às ${hour(match[3])}` : null;
  });
  if (!rules.every(Boolean)) return value;
  const text = rules.join("; ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Link para ligar: só os dígitos (e o + do código do país). */
export function phoneLink(phone: string): string {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}

export const PET_SERVICE_NAME_MAX = 80;
export const PET_SERVICE_ADDRESS_MAX = 160;

/** Indicação de um estabelecimento pelo app (cadastro básico gratuito). */
export type PetServiceInput = { kind: string; name: string; lat: number; lng: number; address?: string; phone?: string };
export type PetServiceErrors = Partial<Record<"kind" | "name" | "location" | "address" | "phone", string>>;

export function validatePetService(input: PetServiceInput): PetServiceErrors {
  const errors: PetServiceErrors = {};
  if (!isPetServiceKind(input.kind)) errors.kind = "Escolha o tipo do estabelecimento";
  const name = (input.name ?? "").trim();
  if (name.length < 2 || name.length > PET_SERVICE_NAME_MAX) errors.name = "Informe o nome (de 2 a 80 caracteres)";
  if (!isValidLatLng(input.lat, input.lng)) errors.location = "Marque o local no mapa";
  if ((input.address ?? "").trim().length > PET_SERVICE_ADDRESS_MAX) errors.address = "O endereço pode ter até 160 caracteres";
  const digits = (input.phone ?? "").replace(/\D/g, "");
  if (digits && (digits.length < 10 || digits.length > 13)) errors.phone = "Telefone com DDD, só números";
  return errors;
}
