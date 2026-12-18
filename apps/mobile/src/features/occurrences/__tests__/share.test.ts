import type { PublicOccurrence } from "@miaucha/shared";
import { createDeviceShare, shareText } from "../share";

const thor: PublicOccurrence = {
  id: "o1",
  type: "lost",
  species: "dog",
  sex: "male",
  petName: "Thor",
  breed: "Golden Retriever",
  color: "Dourado",
  description: "Coleira azul",
  photoUrls: ["https://storage/x.jpg?X-Amz-Signature=abc"],
  publicLocation: { lat: -23.562, lng: -46.657 },
  approxAddress: "Av. Paulista",
  authorPseudonym: "Tutor Laranja 42",
  status: "open",
  isMine: false,
  createdAt: "2026-11-20T09:00:00Z",
};

describe("shareText (divulgar a ocorrência nas redes)", () => {
  it("perdido: chamada, características, região, descrição e como avisar", () => {
    expect(shareText(thor)).toBe(
      ["PET PERDIDO: Thor", "Cão · Macho · Golden Retriever · Dourado", "Visto por último em: Av. Paulista", "Coleira azul", "Viu este pet? Avise pelo app Miaucha."].join("\n"),
    );
  });

  it("avistado e encontrado, sem nome nem detalhes: não deixa linha vazia", () => {
    const bare = { ...thor, petName: null, breed: null, color: null, description: null, approxAddress: null, species: "cat" as const, sex: "unknown" as const };
    expect(shareText({ ...bare, type: "seen" })).toBe(["PET AVISTADO", "Gato", "É seu ou conhece o tutor? Avise pelo app Miaucha."].join("\n"));
    expect(shareText({ ...bare, type: "found", approxAddress: "Centro" })).toBe(
      ["PET ENCONTRADO", "Gato", "Região: Centro", "É seu ou conhece o tutor? Avise pelo app Miaucha."].join("\n"),
    );
  });

  it("não leva coordenadas, pseudônimo nem o link assinado da foto", () => {
    const text = shareText(thor);
    for (const secret of ["-23.562", "-46.657", "Tutor Laranja 42", "http"]) expect(text).not.toContain(secret);
  });
});

describe("createDeviceShare", () => {
  it("abre o compartilhamento do aparelho com o texto", async () => {
    const share = jest.fn(async () => ({ action: "sharedAction" }));
    const alert = jest.fn();
    await createDeviceShare({ Share: { share }, alert })(thor);
    expect(share).toHaveBeenCalledWith({ message: shareText(thor) });
    expect(alert).not.toHaveBeenCalled();
  });

  it("falhou: avisa; fechar a janela no navegador (AbortError) não é erro", async () => {
    const alert = jest.fn();
    await createDeviceShare({ Share: { share: async () => Promise.reject(new Error("x")) }, alert })(thor);
    expect(alert).toHaveBeenCalledWith("Não foi possível compartilhar", "Tente de novo em instantes.");
    alert.mockClear();
    await createDeviceShare({ Share: { share: async () => Promise.reject(Object.assign(new Error("x"), { name: "AbortError" })) }, alert })(thor);
    expect(alert).not.toHaveBeenCalled();
  });
});
