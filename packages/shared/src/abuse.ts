import { isValidLatLng } from "./geo";

export type AbusePhone = { label: string; detail?: string; tel: string };

/** Canal oficial de denúncia de maus-tratos. Telefones conferidos em fontes oficiais ou da imprensa (dez/2026). */
export type AbuseChannel = { title: string; description: string; phones: AbusePhone[] };

const phone = (label: string, detail?: string): AbusePhone => ({ label, ...(detail ? { detail } : {}), tel: `tel:${label.replace(/\D/g, "")}` });

/** Na ordem em que aparecem: emergência primeiro. */
export const ABUSE_CHANNELS: AbuseChannel[] = [
  { title: "Polícia Militar", description: "Se os maus-tratos estão acontecendo agora ou há risco de morte.", phones: [phone("190")] },
  {
    title: "Disque Denúncia - Linha Verde",
    description: "Denúncia anônima de crimes contra animais, 24 horas.",
    phones: [phone("0300 253 1177", "Interior do estado"), phone("(21) 2253-1177", "Capital e região metropolitana")],
  },
  {
    title: "Prefeitura de Volta Redonda",
    description: "Central de Atendimento Único, que encaminha à Secretaria de Proteção e Defesa Animal.",
    phones: [phone("156")],
  },
  { title: "Ministério Público do RJ", description: "Ouvidoria do MPRJ.", phones: [phone("127")] },
  { title: "Delegacia de Polícia", description: "Registre a ocorrência na delegacia mais próxima: maus-tratos a animais é crime (Lei 9.605/98, art. 32).", phones: [] },
  { title: "IBAMA - Linha Verde", description: "Crimes contra animais silvestres.", phones: [phone("0800 61 8080")] },
];

export const ABUSE_DESCRIPTION_MIN = 10;
export const ABUSE_DESCRIPTION_MAX = 1000;

export type AbuseReportInput = { description: string; lat: number; lng: number };
export type AbuseReportErrors = Partial<Record<"description" | "location", string>>;

export function validateAbuseReport(input: AbuseReportInput): AbuseReportErrors {
  const errors: AbuseReportErrors = {};
  const text = (input.description ?? "").trim();
  if (text.length < ABUSE_DESCRIPTION_MIN) errors.description = `Descreva o que aconteceu (pelo menos ${ABUSE_DESCRIPTION_MIN} caracteres)`;
  else if (text.length > ABUSE_DESCRIPTION_MAX) errors.description = `A descrição pode ter até ${ABUSE_DESCRIPTION_MAX} caracteres`;
  if (!isValidLatLng(input.lat, input.lng)) errors.location = "Marque o local no mapa";
  return errors;
}
