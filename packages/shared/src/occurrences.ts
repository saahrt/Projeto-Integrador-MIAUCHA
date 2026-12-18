import { isValidLatLng } from "./geo";
import { MAX_PET_PHOTOS } from "./pets";
import { OCCURRENCE_TYPES, type OccurrenceType } from "./theme";
import { SEX_MESSAGE, isPetSex, type PetSex } from "./sex";
import { SPECIES_MESSAGE, isSpecies, type Species } from "./species";

/** Dados de uma nova ocorrência. `lat`/`lng` são o ponto real: só a API os vê; nunca saem dela (MP-07). */
export type OccurrenceInput = {
  type: OccurrenceType;
  species: Species;
  /** Opcional (versões antigas do app); a API grava "unknown" quando falta. */
  sex?: PetSex;
  petName: string;
  breed: string;
  color: string;
  description: string;
  /** Endereço aproximado digitado pelo usuário (ex.: "Av. Paulista, perto do MASP"). */
  approxAddress: string;
  lat: number;
  lng: number;
  /** Pet do próprio autor ("registrar meu pet como perdido"): a API completa os dados que faltarem. */
  petId?: string;
  /** "Vi este pet": o avistamento (tipo `seen`) aponta para a ocorrência de pet perdido de outra pessoa. */
  sightingOf?: string;
};

/**
 * Edição pelo autor. O tipo não muda. `location` só vem quando o autor escolheu um local novo: o app
 * conhece só o ponto público, e reenviá-lo trocaria o ponto exato por um já deslocado.
 */
export type OccurrenceUpdate = Pick<OccurrenceInput, "species" | "sex" | "petName" | "breed" | "color" | "description" | "approxAddress"> & {
  location?: { lat: number; lng: number };
};

export type OccurrenceErrors = Partial<Record<Exclude<keyof OccurrenceInput, "lat" | "lng" | "petId" | "sightingOf"> | "location", string>>;

export const MAX_OCCURRENCE_PHOTOS = MAX_PET_PHOTOS;
/** NF-03: ocorrência sem atualização por este tempo deixa de aparecer nas buscas. */
export const OCCURRENCE_EXPIRY_DAYS = 30;
/** Raio máximo da busca por proximidade (MP-02). */
export const MAX_SEARCH_RADIUS_KM = 30;
/** Raios que o usuário pode escolher na busca de pets perdidos. */
export const SEARCH_RADIUS_OPTIONS_KM = [1, 3, 5, 10, 20, 30] as const;
/** Máximo de ocorrências devolvidas por busca. */
export const OCCURRENCE_SEARCH_LIMIT = 200;

const LIMITS = { petName: 40, breed: 60, color: 60, approxAddress: 120, description: 500 } as const;

export const OCCURRENCE_MESSAGES = {
  type: "Escolha o tipo: perdido, avistado ou encontrado",
  species: SPECIES_MESSAGE,
  petName: "Informe o nome do pet",
  location: "Não foi possível obter o local. Ative a localização e tente de novo.",
};

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

export function validateOccurrence(input: OccurrenceInput): OccurrenceErrors {
  const errors: OccurrenceErrors = {};
  if (!(OCCURRENCE_TYPES as readonly string[]).includes(input.type)) errors.type = OCCURRENCE_MESSAGES.type;
  if (!isSpecies(input.species)) errors.species = OCCURRENCE_MESSAGES.species;
  if (input.sex !== undefined && !isPetSex(input.sex)) errors.sex = SEX_MESSAGE;
  // Quem perdeu sabe o nome; quem avistou ou encontrou normalmente não.
  if (input.type === "lost" && !text(input.petName)) errors.petName = OCCURRENCE_MESSAGES.petName;
  for (const field of Object.keys(LIMITS) as (keyof typeof LIMITS)[]) {
    if (!errors[field] && text(input[field]).length > LIMITS[field]) errors[field] = `Use até ${LIMITS[field]} caracteres`;
  }
  if (!isValidLatLng(input.lat, input.lng)) errors.location = OCCURRENCE_MESSAGES.location;
  return errors;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Ocorrências atualizadas antes deste instante estão expiradas (NF-03). */
export function occurrenceExpiryCutoff(now: Date = new Date()): Date {
  return new Date(now.getTime() - OCCURRENCE_EXPIRY_DAYS * DAY_MS);
}

export function isOccurrenceExpired(updatedAt: Date, now: Date = new Date()): boolean {
  return updatedAt.getTime() <= occurrenceExpiryCutoff(now).getTime();
}
