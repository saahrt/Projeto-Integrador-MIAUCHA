import {
  ONG_POST_KINDS,
  ORGANIZATION_KINDS,
  isEventOver,
  formatEventDate,
  parseBrDateTime,
  ongPostKindLabel,
  organizationKindLabel,
  validateOngPost,
  validateOrganization,
} from "../organizations";

describe("organizações (ONGs e abrigos)", () => {
  it("tipos e rótulos", () => {
    expect(ORGANIZATION_KINDS).toEqual(["ong", "shelter", "protector"]);
    expect(ORGANIZATION_KINDS.map(organizationKindLabel)).toEqual(["ONG", "Abrigo", "Protetor independente"]);
    expect(ONG_POST_KINDS).toEqual(["adoption", "event", "campaign"]);
    expect(ONG_POST_KINDS.map(ongPostKindLabel)).toEqual(["Adoção", "Evento", "Campanha"]);
  });

  it("perfil: nome, tipo e cidade obrigatórios; contato por telefone ou link (ao menos um)", () => {
    const ok = { name: "Patinhas Unidas", kind: "ong", city: "Barra Mansa", phone: "(24) 99999-0000", link: "" };
    expect(validateOrganization(ok)).toEqual({});
    expect(validateOrganization({ ...ok, phone: "", link: "https://instagram.com/patinhas" })).toEqual({});
    expect(validateOrganization({ name: "a", kind: "x", city: "", phone: "12", link: "javascript:alert(1)" })).toEqual({
      name: "Informe o nome (de 2 a 80 caracteres)",
      kind: "Escolha o tipo de organização",
      city: "Informe a cidade",
      phone: "Telefone com DDD, só números",
      link: "O link precisa começar com https://",
    });
    expect(validateOrganization({ ...ok, phone: "", link: "" })).toEqual({ contact: "Informe um telefone ou um link para contato" });
  });
});

describe("publicações da organização", () => {
  const at = { lat: -22.54, lng: -44.17 };
  const now = new Date("2026-12-10T12:00:00Z");

  it("adoção: título, descrição, espécie e local", () => {
    expect(validateOngPost({ kind: "adoption", title: "Mel, vira-lata dócil", description: "Castrada e vacinada, 2 anos.", species: "dog", ...at }, now)).toEqual({});
    expect(validateOngPost({ kind: "adoption", title: "Mel", description: "curto", species: "", ...at }, now)).toEqual({
      description: "Descreva com pelo menos 10 caracteres",
      species: "Escolha a espécie do animal",
    });
  });

  it("evento: data obrigatória e não pode estar no passado", () => {
    const event = { kind: "event", title: "Feira de adoção", description: "Na praça central, com vacinação.", ...at };
    expect(validateOngPost({ ...event, eventAt: "2026-12-20T14:00:00Z" }, now)).toEqual({});
    expect(validateOngPost({ ...event, eventAt: "" }, now)).toEqual({ eventAt: "Informe a data e a hora do evento" });
    expect(validateOngPost({ ...event, eventAt: "2026-12-01T14:00:00Z" }, now)).toEqual({ eventAt: "A data do evento já passou" });
  });

  it("campanha: link https opcional (vaquinha, Pix...)", () => {
    const campaign = { kind: "campaign", title: "Ração para o abrigo", description: "Precisamos de 200 kg de ração.", ...at };
    expect(validateOngPost({ ...campaign, link: "https://vaquinha.example/abrigo" }, now)).toEqual({});
    expect(validateOngPost(campaign, now)).toEqual({});
    expect(validateOngPost({ ...campaign, link: "http://inseguro.example" }, now)).toEqual({ link: "O link precisa começar com https://" });
  });

  it("tipo, título e local inválidos", () => {
    expect(validateOngPost({ kind: "x", title: "a", description: "Descrição longa o bastante", lat: 999, lng: 0 }, now)).toEqual({
      kind: "Escolha o tipo da publicação",
      title: "Informe o título (de 3 a 80 caracteres)",
      location: "Marque o local no mapa",
    });
  });

  it("isEventOver: o evento some do mural um dia depois da data", () => {
    expect(isEventOver("2026-12-09T13:00:00Z", now)).toBe(false);
    expect(isEventOver("2026-12-09T11:00:00Z", now)).toBe(true);
    expect(isEventOver(null, now)).toBe(false);
  });
});

describe("datas do evento (hora local do aparelho)", () => {
  it("lê dd/mm/aaaa e hh:mm digitados", () => {
    const d = parseBrDateTime("20/12/2026", "14:30")!;
    expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()]).toEqual([2026, 11, 20, 14, 30]);
    expect(parseBrDateTime(" 5/1/2027 ", "9:05")!.getDate()).toBe(5);
  });

  it("data ou hora inválida → null", () => {
    for (const [d, t] of [["31/02/2026", "10:00"], ["20/12/26", "10:00"], ["20/12/2026", "25:00"], ["", "10:00"], ["20/12/2026", ""]]) {
      expect(parseBrDateTime(d, t)).toBeNull();
    }
  });

  it("formata para o cartão: dia da semana, data e hora", () => {
    expect(formatEventDate(new Date(2026, 11, 19, 14, 0).toISOString())).toBe("sáb, 19/12 às 14h");
    expect(formatEventDate(new Date(2026, 11, 21, 9, 30).toISOString())).toBe("seg, 21/12 às 9h30");
  });
});
