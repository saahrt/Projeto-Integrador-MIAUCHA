import { draftsFromOverpass, fetchOverpass, overpassQuery } from "./osm-import";

describe("draftsFromOverpass", () => {
  it("usa o centro de áreas (way), filtra o que não é do setor pet e tira duplicados", () => {
    const drafts = draftsFromOverpass([
      { type: "node", id: 1, lat: -22.5, lon: -44.1, tags: { shop: "pet", name: "Pet House", phone: "+55 24 1" } },
      { type: "way", id: 2, center: { lat: -22.5005, lon: -44.1 }, tags: { shop: "pet", name: "Pet House" } },
      { type: "way", id: 3, center: { lat: -22.6, lon: -44.2 }, tags: { amenity: "veterinary", name: "Vet" } },
      { type: "node", id: 4, lat: -22.7, lon: -44.3, tags: { shop: "agrarian", name: "Fazenda Cachoeira" } },
      { type: "node", id: 5, tags: { shop: "pet", name: "Sem ponto" } },
    ]);
    expect(drafts.map((d) => [d.osmId, d.name, d.lat, d.lng])).toEqual([
      ["node/1", "Pet House", -22.5, -44.1],
      ["way/3", "Vet", -22.6, -44.2],
    ]);
  });
});

describe("overpassQuery", () => {
  it("busca veterinárias, abrigos e lojas do setor pet no raio pedido", () => {
    const q = overpassQuery({ lat: -22.5, lng: -44.1 }, 40000);
    expect(q).toContain("(around:40000,-22.5,-44.1)");
    for (const tag of ['"amenity"="veterinary"', '"amenity"="animal_shelter"', "pet|pet_grooming|animal_feed|agrarian"]) expect(q).toContain(tag);
  });
});

describe("fetchOverpass", () => {
  const reply = (ok: boolean, status: number, text: string) => async () => ({ ok, status, text: async () => text });

  it("servidor lotado (HTML ou 504): tenta de novo, alternando o endereço, até vir JSON", async () => {
    const fetch = jest
      .fn()
      .mockImplementationOnce(reply(false, 504, "<html>busy</html>"))
      .mockImplementationOnce(reply(true, 200, "<?xml version='1.0'?><html>capacity</html>"))
      .mockImplementationOnce(reply(true, 200, '{"elements":[{"type":"node","id":1}]}'));
    const wait = jest.fn(async () => {});
    await expect(fetchOverpass("q", { fetch, wait })).resolves.toEqual([{ type: "node", id: 1 }]);
    expect(fetch).toHaveBeenCalledTimes(3);
    expect(fetch.mock.calls[0][0]).not.toBe(fetch.mock.calls[1][0]);
    expect(wait.mock.calls.map((c) => (c as unknown as [number])[0])).toEqual([5000, 10000]);
  });

  it("esgotou as tentativas: erro claro", async () => {
    const fetch = jest.fn(reply(false, 504, "busy"));
    await expect(fetchOverpass("q", { fetch, tries: 2, wait: async () => {} })).rejects.toThrow("Overpass indisponível");
  });
});
