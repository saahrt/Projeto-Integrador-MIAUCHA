import { occurrenceStyle, petSexLabel, speciesLabel, type PublicOccurrence } from "@miaucha/shared";

/**
 * Texto para divulgar a ocorrência no WhatsApp e nas redes. Só o que descreve o pet e a região escrita
 * por quem registrou: sem coordenadas, sem pseudônimo e sem a foto (o link dela é assinado e expira).
 */
export function shareText(o: PublicOccurrence): string {
  const lost = o.type === "lost";
  const headline = `PET ${occurrenceStyle(o.type).label.toUpperCase()}`;
  return [
    o.petName ? `${headline}: ${o.petName}` : headline,
    [speciesLabel(o.species), o.sex && o.sex !== "unknown" ? petSexLabel(o.sex) : null, o.breed, o.color].filter(Boolean).join(" · "),
    o.approxAddress ? `${lost ? "Visto por último em" : "Região"}: ${o.approxAddress}` : null,
    o.description,
    lost ? "Viu este pet? Avise pelo app Miaucha." : "É seu ou conhece o tutor? Avise pelo app Miaucha.",
  ]
    .filter(Boolean)
    .join("\n");
}

type Deps = {
  Share: { share(content: { message: string }): Promise<unknown> };
  alert: (title: string, message: string) => void;
};

/** Abre a janela de compartilhar do aparelho (WhatsApp, Instagram, Facebook...). */
export function createDeviceShare({ Share, alert }: Deps) {
  return async (o: PublicOccurrence): Promise<void> => {
    try {
      await Share.share({ message: shareText(o) });
    } catch (error) {
      // No navegador, fechar a janela rejeita com AbortError: a pessoa só desistiu.
      if ((error as { name?: string } | null)?.name === "AbortError") return;
      alert("Não foi possível compartilhar", "Tente de novo em instantes.");
    }
  };
}
