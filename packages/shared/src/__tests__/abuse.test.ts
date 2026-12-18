import { ABUSE_CHANNELS, ABUSE_DESCRIPTION_MAX, validateAbuseReport } from "../abuse";

describe("canais oficiais de denúncia de maus-tratos", () => {
  it("emergência primeiro (190), depois Disque Denúncia, prefeitura, MPRJ, delegacia e IBAMA", () => {
    expect(ABUSE_CHANNELS.map((c) => c.title)).toEqual([
      "Polícia Militar",
      "Disque Denúncia - Linha Verde",
      "Prefeitura de Volta Redonda",
      "Ministério Público do RJ",
      "Delegacia de Polícia",
      "IBAMA - Linha Verde",
    ]);
    expect(ABUSE_CHANNELS[0]).toMatchObject({ phones: [{ label: "190", tel: "tel:190" }] });
  });

  it("o Disque Denúncia tem o número do interior (Barra Mansa, Volta Redonda) e o da capital", () => {
    const disque = ABUSE_CHANNELS.find((c) => c.title.startsWith("Disque"))!;
    expect(disque.phones).toEqual([
      { label: "0300 253 1177", detail: "Interior do estado", tel: "tel:03002531177" },
      { label: "(21) 2253-1177", detail: "Capital e região metropolitana", tel: "tel:2122531177" },
    ]);
  });

  it("todo telefone tem um link tel: só com dígitos; a delegacia não tem telefone fixo", () => {
    for (const channel of ABUSE_CHANNELS) {
      for (const phone of channel.phones) expect(phone.tel).toMatch(/^tel:\d+$/);
    }
    expect(ABUSE_CHANNELS.find((c) => c.title === "Delegacia de Polícia")!.phones).toEqual([]);
  });
});

describe("validateAbuseReport (registro no Miaucha)", () => {
  const ok = { description: "Cachorro preso em corrente curta, sem água, há dias", lat: -22.5, lng: -44.1 };

  it("válido: sem erros", () => {
    expect(validateAbuseReport(ok)).toEqual({});
  });

  it("descrição de 10 a 1000 caracteres e local marcado", () => {
    expect(validateAbuseReport({ description: "  curto ", lat: 999, lng: 0 })).toEqual({
      description: "Descreva o que aconteceu (pelo menos 10 caracteres)",
      location: "Marque o local no mapa",
    });
    expect(validateAbuseReport({ ...ok, description: "a".repeat(ABUSE_DESCRIPTION_MAX + 1) })).toEqual({
      description: `A descrição pode ter até ${ABUSE_DESCRIPTION_MAX} caracteres`,
    });
  });
});
