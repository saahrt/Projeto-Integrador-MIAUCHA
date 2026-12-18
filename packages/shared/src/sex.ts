/** Sexo do animal. "Não sei" é comum para quem avistou ou encontrou um pet. */
export const PET_SEXES = ["male", "female", "unknown"] as const;
export type PetSex = (typeof PET_SEXES)[number];

export const SEX_MESSAGE = "Escolha o sexo do animal";

const LABELS: Record<PetSex, string> = { male: "Macho", female: "Fêmea", unknown: "Não sei" };

export function petSexLabel(sex: PetSex): string {
  return LABELS[sex];
}

export function isPetSex(value: unknown): value is PetSex {
  return typeof value === "string" && (PET_SEXES as readonly string[]).includes(value);
}
