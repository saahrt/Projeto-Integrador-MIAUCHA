import {
  PET_SERVICE_KINDS,
  dedupeServices,
  formatOpeningHours,
  osmToPetService,
  petServiceKindLabel,
  phoneLink,
  validatePetService,
  type PetServiceDraft,
} from "../services";

const at = { lat: -22.54, lng: -44.17 };

describe("tipos de serviço do diretório", () => {
  it("veterinária, pet shop, abrigo/ONG e ração", () => {
    expect(PET_SERVICE_KINDS).toEqual(["vet", "petshop", "shelter", "feed"]);
    expect(PET_SERVICE_KINDS.map(petServiceKindLabel)).toEqual(["Veterinária", "Pet shop", "Abrigo e ONG", "Ração e agropecuária"]);
  });
});

describe("osmToPetService (dados do OpenStreetMap)", () => {
  it("veterinária com endereço, telefone, site e horário", () => {
    expect(
      osmToPetService(
        {
          amenity: "veterinary",
          name: "Clínica VET+",
          "addr:street": "Rua Teodora",
          "addr:housenumber": "10",
          "addr:suburb": "Centro",
          phone: "+55 24 3333 1180",
          website: "https://vet.example",
          opening_hours: "24/7",
        },
        at,
      ),
    ).toEqual({ kind: "vet", name: "Clínica VET+", ...at, address: "Rua Teodora, 10 - Centro", phone: "+55 24 3333 1180", website: "https://vet.example", openingHours: "24/7" });
  });

  it("pet shop e banho e tosa viram pet shop; abrigo sem nome ganha um nome", () => {
    expect(osmToPetService({ shop: "pet", name: "Pet House" }, at)?.kind).toBe("petshop");
    expect(osmToPetService({ shop: "pet_grooming", name: "Banho e Tosa" }, at)?.kind).toBe("petshop");
    expect(osmToPetService({ amenity: "animal_shelter" }, at)).toMatchObject({ kind: "shelter", name: "Abrigo de animais" });
    expect(osmToPetService({ shop: "animal_feed", name: "Casa da Ração" }, at)?.kind).toBe("feed");
  });

  it("agropecuária só entra se vender ração (tag ou nome); fazenda e loja de ferramentas ficam de fora", () => {
    expect(osmToPetService({ shop: "agrarian", agrarian: "feed;seeds", name: "Lírio dos Vales" }, at)?.kind).toBe("feed");
    expect(osmToPetService({ shop: "agrarian", name: "Agropecuária Cantinho" }, at)?.kind).toBe("feed");
    expect(osmToPetService({ shop: "agrarian", name: "Rações Boa Vista" }, at)?.kind).toBe("feed");
    expect(osmToPetService({ shop: "agrarian", name: "Fazenda Cachoeira" }, at)).toBeNull();
    expect(osmToPetService({ shop: "agrarian", name: "Impletec Comercial Agrícola" }, at)).toBeNull();
  });

  it("sem nome (fora os abrigos) ou de outro tipo: fica de fora", () => {
    expect(osmToPetService({ shop: "pet" }, at)).toBeNull();
    expect(osmToPetService({ shop: "bakery", name: "Padaria" }, at)).toBeNull();
  });

  it("telefone pela chave contact:phone; vários telefones: o primeiro", () => {
    expect(osmToPetService({ shop: "pet", name: "A", "contact:phone": "+55 24 99999-0000;+55 24 3333-0000" }, at)?.phone).toBe("+55 24 99999-0000");
  });
});

describe("dedupeServices", () => {
  const base = (data: Partial<PetServiceDraft>): PetServiceDraft => ({ kind: "petshop", name: "Pet House", ...at, address: null, phone: null, website: null, openingHours: null, ...data });

  it("mesmo nome (sem acento e maiúscula) a menos de 300 m: fica um só, o mais completo", () => {
    const list = dedupeServices([
      base({ address: "Rua Costa Rica" }),
      base({ name: "PET HOUSE", lat: at.lat + 0.001, phone: "+55 24 98131 1218", openingHours: "Mo-Sa 08:00-18:00" }),
      base({ name: "Lirio dos Vales", kind: "feed" }),
      base({ name: "Lírio dos Vales", kind: "feed", lat: at.lat + 0.0005 }),
    ]);
    expect(list.map((s) => s.name)).toEqual(["PET HOUSE", "Lirio dos Vales"]);
  });

  it("mesmo nome longe (filiais): os dois ficam", () => {
    expect(dedupeServices([base({}), base({ lat: at.lat + 0.05 })])).toHaveLength(2);
  });
});

describe("formatOpeningHours (horário do OpenStreetMap em português)", () => {
  it.each([
    ["24/7", "24 horas"],
    ["Mo-Sa 08:00-18:00", "Seg a sáb, 8h às 18h"],
    ["Mo-Fr 08:00-17:30; Sa 08:00-12:00", "Seg a sex, 8h às 17h30; sáb, 8h às 12h"],
    ["Mo-Su 08:00-18:00", "Todos os dias, 8h às 18h"],
    ["Mo,We,Fr 09:00-12:00", "Seg, qua, sex, 9h às 12h"],
  ])("%s → %s", (raw, expected) => {
    expect(formatOpeningHours(raw)).toBe(expected);
  });

  it("formato que não reconhece: devolve como veio", () => {
    expect(formatOpeningHours("Mo-Fr 08:00-12:00,14:00-18:00; PH off")).toBe("Mo-Fr 08:00-12:00,14:00-18:00; PH off");
  });
});

describe("phoneLink", () => {
  it("monta o tel: só com dígitos e o +", () => {
    expect(phoneLink("+55 24 3333-1180")).toBe("tel:+552433331180");
    expect(phoneLink("(24) 99999-0000")).toBe("tel:24999990000");
  });
});

describe("validatePetService (indicar um estabelecimento)", () => {
  const ok = { kind: "vet", name: "Clínica Amigo Fiel", lat: -22.5, lng: -44.1, address: "Rua A, 10", phone: "(24) 3333-0000" };

  it("válido: sem erros (endereço e telefone são opcionais)", () => {
    expect(validatePetService(ok)).toEqual({});
    expect(validatePetService({ ...ok, address: "", phone: "" })).toEqual({});
  });

  it("aponta cada problema no campo", () => {
    expect(validatePetService({ kind: "x", name: " a ", lat: 200, lng: 0, address: "a".repeat(161), phone: "123" })).toEqual({
      kind: "Escolha o tipo do estabelecimento",
      name: "Informe o nome (de 2 a 80 caracteres)",
      location: "Marque o local no mapa",
      address: "O endereço pode ter até 160 caracteres",
      phone: "Telefone com DDD, só números",
    });
  });
});
