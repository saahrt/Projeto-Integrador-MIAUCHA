import { encodeGeohash, PET_SERVICES_GEOHASH_PRECISION, type LatLng, type PetService, type PetServiceDraft } from "@miaucha/shared";
import { importOsmServices } from "../src/services/osm-import";
import { closeTestApp, createTestApp, signUpVerified, type TestContext } from "./helpers";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestApp();
});

afterAll(() => closeTestApp(ctx));

/** Ponto sorteado longe dos outros testes (todos usam o mesmo banco). */
function uniqueSpot(): LatLng {
  const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
  return { lat: round6(-50 + Math.random() * 100), lng: round6(-170 + Math.random() * 340) };
}

const north = (p: LatLng, km: number): LatLng => ({ lat: p.lat + km / 111.195, lng: p.lng });
const cell = (p: LatLng) => encodeGeohash(p.lat, p.lng, PET_SERVICES_GEOHASH_PRECISION);

async function user() {
  const { body } = await signUpVerified(ctx);
  const auth = { Authorization: `Bearer ${body.accessToken}` };
  return {
    auth,
    search: async (query: Record<string, string>) => (await ctx.http.get("/services").query(query).set(auth).expect(200)).body as PetService[],
    suggest: (data: object) => ctx.http.post("/services").set(auth).send(data),
    remove: (id: string) => ctx.http.delete(`/services/${id}`).set(auth),
  };
}

const draft = (at: LatLng, data: Partial<PetServiceDraft> = {}): PetServiceDraft => ({
  kind: "vet",
  name: "Clínica",
  ...at,
  address: null,
  phone: null,
  website: null,
  openingHours: null,
  ...data,
});

describe("GET /services (diretório de serviços pet)", () => {
  it("busca pela região de ~5 km (geohash), ordena pela distância e filtra por tipo", async () => {
    const t = await user();
    const spot = uniqueSpot();
    await importOsmServices(ctx.pool, [
      // 15 km: sempre mais longe do centro da célula (~5 km) que um ponto dentro dela.
      { osmId: `node/${Date.now()}1`, ...draft(north(spot, 15), { name: "Pet Longe", kind: "petshop" }) },
      { osmId: `node/${Date.now()}2`, ...draft(spot, { name: "Vet Perto", phone: "+55 24 3333 1180", openingHours: "24/7" }) },
      { osmId: `node/${Date.now()}3`, ...draft(north(spot, 60), { name: "Fora do raio" }) },
    ]);

    const all = await t.search({ geohash: cell(spot) });
    expect(all.map((s) => s.name)).toEqual(["Vet Perto", "Pet Longe"]);
    expect(all[0]).toEqual({
      id: expect.any(String),
      kind: "vet",
      name: "Vet Perto",
      location: spot,
      address: null,
      phone: "+55 24 3333 1180",
      website: null,
      openingHours: "24/7",
      source: "osm",
    });
    expect((await t.search({ geohash: cell(spot), kind: "petshop" })).map((s) => s.name)).toEqual(["Pet Longe"]);
  });

  it("só aceita a região aproximada: geohash de 5 caracteres (nada de lat/lng do usuário)", async () => {
    const t = await user();
    await ctx.http.get("/services").query({ geohash: "6gyf4bq" }).set(t.auth).expect(400);
    await ctx.http.get("/services").query({ lat: "-22.5", lng: "-44.1" }).set(t.auth).expect(400);
    await ctx.http.get("/services").query({ geohash: "6gyf4", kind: "padaria" }).set(t.auth).expect(400);
  });

  it("sem login → 401", async () => {
    await ctx.http.get("/services").query({ geohash: "6gyf4" }).expect(401);
  });
});

describe("POST /services (indicar um estabelecimento)", () => {
  it("cria como indicação da comunidade e já aparece na busca", async () => {
    const t = await user();
    const spot = uniqueSpot();
    const res = await t.suggest({ kind: "shelter", name: "  ONG Amigos  ", ...spot, address: "Rua A, 10", phone: "(24) 3333-0000" }).expect(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      kind: "shelter",
      name: "ONG Amigos",
      location: spot,
      address: "Rua A, 10",
      phone: "(24) 3333-0000",
      website: null,
      openingHours: null,
      source: "community",
    });
    expect((await t.search({ geohash: cell(spot) })).map((s) => s.id)).toEqual([res.body.id]);
  });

  it("dados inválidos → 400 com o erro de cada campo", async () => {
    const t = await user();
    const res = await t.suggest({ kind: "x", name: "a", lat: 300, lng: 0 }).expect(400);
    expect(res.body.errors).toMatchObject({ kind: expect.any(String), name: expect.any(String), location: expect.any(String) });
  });
});

describe("DELETE /services/:id", () => {
  it("quem indicou remove a própria indicação; outro usuário ou um registro do OSM → 404", async () => {
    const ana = await user();
    const bia = await user();
    const spot = uniqueSpot();
    const mine = (await ana.suggest({ kind: "vet", name: "Vet da Ana", ...spot }).expect(201)).body as PetService;
    await importOsmServices(ctx.pool, [{ osmId: `node/${Date.now()}9`, ...draft(spot, { name: "Do OSM" }) }]);
    const osm = (await ana.search({ geohash: cell(spot) })).find((s) => s.source === "osm")!;

    await bia.remove(mine.id).expect(404);
    await ana.remove(osm.id).expect(404);
    await ana.remove("nao-e-uuid").expect(404);
    await ana.remove(mine.id).expect(204);
    expect((await ana.search({ geohash: cell(spot) })).map((s) => s.name)).toEqual(["Do OSM"]);
  });
});

describe("importOsmServices", () => {
  it("importar de novo atualiza em vez de duplicar", async () => {
    const t = await user();
    const spot = uniqueSpot();
    const osmId = `node/${Date.now()}7`;
    expect(await importOsmServices(ctx.pool, [{ osmId, ...draft(spot, { name: "Antigo" }) }])).toBe(1);
    await importOsmServices(ctx.pool, [{ osmId, ...draft(spot, { name: "Novo nome", phone: "+55 24 1234 5678" }) }]);
    const found = await t.search({ geohash: cell(spot) });
    expect(found.map((s) => [s.name, s.phone])).toEqual([["Novo nome", "+55 24 1234 5678"]]);
  });
});
