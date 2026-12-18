import { isValidLatLng, type LatLng } from "./geo";
import { SPECIES_MESSAGE, isSpecies, type Species } from "./species";

/** Organizações da causa animal: o perfil é público por escolha de quem cadastra. */
export const ORGANIZATION_KINDS = ["ong", "shelter", "protector"] as const;
export type OrganizationKind = (typeof ORGANIZATION_KINDS)[number];

const ORG_LABELS: Record<OrganizationKind, string> = { ong: "ONG", shelter: "Abrigo", protector: "Protetor independente" };
export const organizationKindLabel = (kind: OrganizationKind) => ORG_LABELS[kind];
export const isOrganizationKind = (v: unknown): v is OrganizationKind => typeof v === "string" && (ORGANIZATION_KINDS as readonly string[]).includes(v);

/** Publicações do mural das ONGs. */
export const ONG_POST_KINDS = ["adoption", "event", "campaign"] as const;
export type OngPostKind = (typeof ONG_POST_KINDS)[number];

const POST_LABELS: Record<OngPostKind, string> = { adoption: "Adoção", event: "Evento", campaign: "Campanha" };
export const ongPostKindLabel = (kind: OngPostKind) => POST_LABELS[kind];
export const isOngPostKind = (v: unknown): v is OngPostKind => typeof v === "string" && (ONG_POST_KINDS as readonly string[]).includes(v);

export const MAX_ONG_POST_PHOTOS = 3;
/** O app manda só o geohash de 5 caracteres (~5 km); a busca cobre este raio a partir do centro. */
export const ONG_POSTS_RADIUS_KM = 50;
export const ONG_POSTS_LIMIT = 100;
/** Um evento sai do mural um dia depois da data marcada. */
const EVENT_GRACE_MS = 24 * 60 * 60 * 1000;

/** Perfil público da organização, como a API devolve. */
export type Organization = { name: string; kind: OrganizationKind; city: string; phone: string | null; link: string | null };

export type OngPost = {
  id: string;
  kind: OngPostKind;
  title: string;
  description: string;
  species: Species | null;
  eventAt: string | null;
  link: string | null;
  location: LatLng;
  photoUrls: string[];
  organization: Organization;
  createdAt: string;
  /** Publicação da própria organização de quem vê. */
  isMine: boolean;
};

export type OrganizationInput = { name: string; kind: string; city: string; phone?: string; link?: string };
export type OrganizationErrors = Partial<Record<"name" | "kind" | "city" | "phone" | "link" | "contact", string>>;

const HTTPS_MESSAGE = "O link precisa começar com https://";
const isHttps = (value: string) => /^https:\/\/[^\s]+\.[^\s]+$/i.test(value);

export function validateOrganization(input: OrganizationInput): OrganizationErrors {
  const errors: OrganizationErrors = {};
  const name = (input.name ?? "").trim();
  if (name.length < 2 || name.length > 80) errors.name = "Informe o nome (de 2 a 80 caracteres)";
  if (!isOrganizationKind(input.kind)) errors.kind = "Escolha o tipo de organização";
  if (!(input.city ?? "").trim()) errors.city = "Informe a cidade";
  const phone = (input.phone ?? "").replace(/\D/g, "");
  const link = (input.link ?? "").trim();
  if (phone && (phone.length < 10 || phone.length > 13)) errors.phone = "Telefone com DDD, só números";
  if (link && !isHttps(link)) errors.link = HTTPS_MESSAGE;
  if (!phone && !link) errors.contact = "Informe um telefone ou um link para contato";
  return errors;
}

export type OngPostInput = {
  kind: string;
  title: string;
  description: string;
  species?: string;
  eventAt?: string;
  link?: string;
  lat: number;
  lng: number;
};
export type OngPostErrors = Partial<Record<"kind" | "title" | "description" | "species" | "eventAt" | "link" | "location", string>>;

export function validateOngPost(input: OngPostInput, now: Date = new Date()): OngPostErrors {
  const errors: OngPostErrors = {};
  if (!isOngPostKind(input.kind)) errors.kind = "Escolha o tipo da publicação";
  const title = (input.title ?? "").trim();
  if (title.length < 3 || title.length > 80) errors.title = "Informe o título (de 3 a 80 caracteres)";
  const description = (input.description ?? "").trim();
  if (description.length < 10) errors.description = "Descreva com pelo menos 10 caracteres";
  else if (description.length > 1000) errors.description = "A descrição pode ter até 1000 caracteres";
  if (input.kind === "adoption" && !isSpecies(input.species)) errors.species = SPECIES_MESSAGE;
  if (input.kind === "event") {
    const when = input.eventAt ? new Date(input.eventAt) : null;
    if (!when || Number.isNaN(when.getTime())) errors.eventAt = "Informe a data e a hora do evento";
    else if (when.getTime() < now.getTime()) errors.eventAt = "A data do evento já passou";
  }
  const link = (input.link ?? "").trim();
  if (link && !isHttps(link)) errors.link = HTTPS_MESSAGE;
  if (!isValidLatLng(input.lat, input.lng)) errors.location = "Marque o local no mapa";
  return errors;
}

export function isEventOver(eventAt: string | null, now: Date = new Date()): boolean {
  return eventAt !== null && new Date(eventAt).getTime() + EVENT_GRACE_MS < now.getTime();
}

/** "20/12/2026" + "14:30" digitados → data na hora local do aparelho, ou null se não existir. */
export function parseBrDateTime(date: string, time: string): Date | null {
  const d = date.trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  const t = time.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!d || !t) return null;
  const [day, month, year, hour, minute] = [Number(d[1]), Number(d[2]), Number(d[3]), Number(t[1]), Number(t[2])];
  if (hour > 23 || minute > 59) return null;
  const result = new Date(year, month - 1, day, hour, minute);
  // 31/02 vira 03/03 no Date: confere se o dia continua o mesmo.
  return result.getDate() === day && result.getMonth() === month - 1 ? result : null;
}

const WEEKDAYS = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
const two = (n: number) => String(n).padStart(2, "0");

/** "sáb, 19/12 às 14h" (ou "às 9h30"), na hora local do aparelho. */
export function formatEventDate(iso: string): string {
  const d = new Date(iso);
  const minutes = d.getMinutes() ? two(d.getMinutes()) : "";
  return `${WEEKDAYS[d.getDay()]}, ${two(d.getDate())}/${two(d.getMonth() + 1)} às ${d.getHours()}h${minutes}`;
}
