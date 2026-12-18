import { encodeGeohash, type PetService } from "@miaucha/shared";
import { createApiSession, type FetchLike } from "@/features/auth/apiSession";
import type { SessionStorage, StoredSession } from "@/features/auth/sessionStorage";
import { createHttpServicesClient, createMockServicesClient } from "../servicesClient";

const here = { lat: -22.5446, lng: -44.1714 };

const svc = (id: string, lat: number, data: Partial<PetService> = {}): PetService => ({
  id,
  kind: "vet",
  name: `Lugar ${id}`,
  location: { lat, lng: here.lng },
  address: null,
  phone: null,
  website: null,
  openingHours: null,
  source: "osm",
  ...data,
});

function setup(reply: (path: string, body: unknown) => { status: number; body?: unknown }) {
  const calls: { method: string; path: string; body: unknown }[] = [];
  const fetch: FetchLike = async (url, init) => {
    const call = { method: init.method, path: url.replace("https://api.teste", ""), body: init.body ? JSON.parse(init.body) : undefined };
    calls.push(call);
    const r = reply(call.path, call.body);
    return { ok: r.status < 300, status: r.status, json: async () => r.body };
  };
  let current: StoredSession | null = { accessToken: "a", refreshToken: "r", user: { id: "u1", name: "Ana", hasConsent: true } };
  const storage: SessionStorage = { load: async () => current, save: async (s) => void (current = s), clear: async () => void (current = null) };
  return { client: createHttpServicesClient({ session: createApiSession({ baseUrl: "https://api.teste", storage, fetch }) }), calls };
}

describe("createHttpServicesClient", () => {
  it("manda só o geohash de 5 caracteres (nunca lat/lng) e ordena pela distância calculada no aparelho", async () => {
    const { client, calls } = setup(() => ({ status: 200, body: [svc("longe", here.lat + 0.05), svc("perto", here.lat + 0.001)] }));
    const list = await client.nearby(here, "vet");
    expect(calls[0].path).toBe(`/services?geohash=${encodeGeohash(here.lat, here.lng, 5)}&kind=vet`);
    expect(calls[0].path).not.toContain(String(here.lat));
    expect(list.map((s) => s.id)).toEqual(["perto", "longe"]);
    expect(list[0].distanceMeters).toBeGreaterThan(100);
    expect(list[0].distanceMeters).toBeLessThan(120);
  });

  it("sem tipo: não manda o filtro", async () => {
    const { client, calls } = setup(() => ({ status: 200, body: [] }));
    await client.nearby(here);
    expect(calls[0].path).toBe(`/services?geohash=${encodeGeohash(here.lat, here.lng, 5)}`);
  });

  it("indicar e remover", async () => {
    const created = svc("novo", here.lat, { source: "community" });
    const { client, calls } = setup((path) => (path === "/services" ? { status: 201, body: created } : { status: 204 }));
    const input = { kind: "vet", name: "Nova", lat: here.lat, lng: here.lng, address: "", phone: "" };
    expect(await client.suggest(input)).toEqual(created);
    await client.remove("novo");
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(["POST /services", "DELETE /services/novo"]);
    expect(calls[0].body).toEqual(input);
  });
});

describe("createMockServicesClient (modo demonstração)", () => {
  it("tem exemplos de cada tipo perto de quem busca, filtra e aceita indicação", async () => {
    const client = createMockServicesClient();
    const all = await client.nearby(here);
    expect(new Set(all.map((s) => s.kind))).toEqual(new Set(["vet", "petshop", "shelter", "feed"]));
    expect(all.every((s) => s.name.includes("exemplo"))).toBe(true);
    expect((await client.nearby(here, "shelter")).every((s) => s.kind === "shelter")).toBe(true);
    const mine = await client.suggest({ kind: "vet", name: "Clínica Nova", lat: here.lat, lng: here.lng });
    expect((await client.nearby(here, "vet")).map((s) => s.id)).toContain(mine.id);
    await expect(client.suggest({ kind: "x", name: "", lat: 0, lng: 0 })).rejects.toThrow("Escolha o tipo do estabelecimento");
  });
});
