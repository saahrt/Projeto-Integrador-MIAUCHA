import { encodeGeohash, type LatLng, type OngPost } from "@miaucha/shared";
import { closeTestApp, createTestApp, expectNoPrivateData, signUpVerified, type TestContext } from "./helpers";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestApp();
});

afterAll(() => closeTestApp(ctx));

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9, 8, 7, 6, 5]);
const future = () => new Date(Date.now() + 7 * 24 * 3600 * 1000).toISOString();

function uniqueSpot(): LatLng {
  const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
  return { lat: round6(-50 + Math.random() * 100), lng: round6(-170 + Math.random() * 340) };
}
const north = (p: LatLng, km: number): LatLng => ({ lat: Math.round((p.lat + km / 111.195) * 1e6) / 1e6, lng: p.lng });
const cell = (p: LatLng) => encodeGeohash(p.lat, p.lng, 5);

const org = { name: "Patinhas Unidas", kind: "ong", city: "Barra Mansa", phone: "(24) 99999-0000", link: "https://instagram.com/patinhas" };

async function user() {
  const { body, email } = await signUpVerified(ctx);
  const auth = { Authorization: `Bearer ${body.accessToken}` };
  return {
    email,
    auth,
    getOrg: () => ctx.http.get("/me/organization").set(auth),
    saveOrg: (data: object) => ctx.http.put("/me/organization").set(auth).send(data),
    post: (data: object) => ctx.http.post("/me/organization/posts").set(auth).send(data),
    myPosts: async () => (await ctx.http.get("/me/organization/posts").set(auth).expect(200)).body as OngPost[],
    remove: (id: string) => ctx.http.delete(`/me/organization/posts/${id}`).set(auth),
    feed: async (query: Record<string, string>) => (await ctx.http.get("/ong-posts").query(query).set(auth).expect(200)).body as OngPost[],
    addPhoto: async (postId: string) => {
      const req = await ctx.http.post(`/me/organization/posts/${postId}/photos`).set(auth).send({ contentType: "image/jpeg" }).expect(201);
      await fetch(req.body.uploadUrl, { method: "PUT", body: new Uint8Array(jpeg), headers: { "Content-Type": "image/jpeg" } });
      return (await ctx.http.post(`/me/organization/posts/${postId}/photos/${req.body.photoId}/confirm`).set(auth).send().expect(200)).body as { url: string };
    },
  };
}

describe("perfil da organização (/me/organization)", () => {
  it("sem cadastro → 404; cadastra, atualiza e lê (perfil público, sem e-mail)", async () => {
    const ana = await user();
    await ana.getOrg().expect(404);
    const created = await ana.saveOrg(org).expect(200);
    expect(created.body).toEqual({ name: "Patinhas Unidas", kind: "ong", city: "Barra Mansa", phone: "(24) 99999-0000", link: "https://instagram.com/patinhas" });
    await ana.saveOrg({ ...org, name: "Patinhas Unidas BM", link: "" }).expect(200);
    const read = await ana.getOrg().expect(200);
    expect(read.body).toMatchObject({ name: "Patinhas Unidas BM", link: null });
    expectNoPrivateData(read.body, ana.email);
  });

  it("dados inválidos → 400 com o erro de cada campo", async () => {
    const ana = await user();
    const res = await ana.saveOrg({ name: "a", kind: "x", city: "", phone: "", link: "" }).expect(400);
    expect(Object.keys(res.body.errors).sort()).toEqual(["city", "contact", "kind", "name"]);
  });
});

describe("publicações (/me/organization/posts e /ong-posts)", () => {
  it("só quem cadastrou a organização publica", async () => {
    const bia = await user();
    const res = await bia.post({ kind: "campaign", title: "Ração", description: "Precisamos de ração.", ...uniqueSpot() }).expect(403);
    expect(res.body.message).toBe("Cadastre sua organização antes de publicar");
  });

  it("publica adoção, evento e campanha; o mural mostra os da região com a organização, sem e-mail", async () => {
    const ana = await user();
    await ana.saveOrg(org).expect(200);
    const spot = uniqueSpot();
    const adoption = (await ana.post({ kind: "adoption", title: "Mel para adoção", description: "Dócil, castrada e vacinada.", species: "dog", ...spot }).expect(201)).body as OngPost;
    await ana.post({ kind: "event", title: "Feira de adoção", description: "Na praça central, das 9h às 13h.", eventAt: future(), ...north(spot, 10) }).expect(201);
    await ana.post({ kind: "campaign", title: "Ração para o abrigo", description: "Meta de 200 kg de ração.", link: "https://vaquinha.example/x", ...north(spot, 20) }).expect(201);
    await ana.post({ kind: "campaign", title: "Longe demais", description: "Fora do raio de 50 km.", ...north(spot, 120) }).expect(201);

    expect(adoption).toMatchObject({ kind: "adoption", title: "Mel para adoção", species: "dog", eventAt: null, location: spot, photoUrls: [], isMine: true, organization: { name: "Patinhas Unidas", kind: "ong" } });

    const bia = await user();
    const feed = await bia.feed({ geohash: cell(spot) });
    expect(feed.map((p) => p.title).sort()).toEqual(["Feira de adoção", "Mel para adoção", "Ração para o abrigo"]);
    expect(feed.every((p) => !p.isMine)).toBe(true);
    expectNoPrivateData(feed, ana.email);
    expect((await bia.feed({ geohash: cell(spot), kind: "event" })).map((p) => p.title)).toEqual(["Feira de adoção"]);
  });

  it("evento que já passou sai do mural, mas continua na lista da organização", async () => {
    const ana = await user();
    await ana.saveOrg(org).expect(200);
    const spot = uniqueSpot();
    const ev = (await ana.post({ kind: "event", title: "Mutirão", description: "Mutirão de castração no bairro.", eventAt: future(), ...spot }).expect(201)).body as OngPost;
    await ctx.pool.query("update ong_posts set event_at = now() - interval '2 days' where id = $1", [ev.id]);
    expect(await ana.feed({ geohash: cell(spot) })).toEqual([]);
    expect((await ana.myPosts()).map((p) => p.id)).toEqual([ev.id]);
  });

  it("fotos: até 3, aparecem no mural; apagar a publicação apaga os arquivos", async () => {
    const ana = await user();
    await ana.saveOrg(org).expect(200);
    const spot = uniqueSpot();
    const post = (await ana.post({ kind: "adoption", title: "Tom para adoção", description: "Gato adulto, muito carinhoso.", species: "cat", ...spot }).expect(201)).body as OngPost;
    const { url } = await ana.addPhoto(post.id);
    expect((await ana.feed({ geohash: cell(spot) }))[0].photoUrls).toHaveLength(1);

    const bia = await user();
    await bia.remove(post.id).expect(404);
    await ana.remove(post.id).expect(204);
    expect(await ana.feed({ geohash: cell(spot) })).toEqual([]);
    expect((await fetch(url)).status).toBe(404);
  });

  it("geohash obrigatório de 5 caracteres; dados inválidos → 400", async () => {
    const ana = await user();
    await ctx.http.get("/ong-posts").query({ lat: "-22", lng: "-44" }).set(ana.auth).expect(400);
    await ana.saveOrg(org).expect(200);
    const res = await ana.post({ kind: "event", title: "Ev", description: "curto", lat: 999, lng: 0 }).expect(400);
    expect(Object.keys(res.body.errors).sort()).toEqual(["description", "eventAt", "location", "title"]);
  });

  it("apagar a organização apaga as publicações e as fotos; a conta continua", async () => {
    const ana = await user();
    await ctx.http.delete("/me/organization").set(ana.auth).expect(404);
    await ana.saveOrg(org).expect(200);
    const spot = uniqueSpot();
    const post = (await ana.post({ kind: "adoption", title: "Lua para adoção", description: "Gata calma e castrada.", species: "cat", ...spot }).expect(201)).body as OngPost;
    const { url } = await ana.addPhoto(post.id);
    await ctx.http.delete("/me/organization").set(ana.auth).expect(204);
    await ana.getOrg().expect(404);
    expect(await ana.feed({ geohash: cell(spot) })).toEqual([]);
    expect((await fetch(url)).status).toBe(404);
    await ctx.http.get("/me").set(ana.auth).expect(200);
    // Pode cadastrar de novo depois.
    await ana.saveOrg(org).expect(200);
  });

  it("excluir a conta apaga a organização, as publicações e as fotos", async () => {
    const ana = await user();
    await ana.saveOrg(org).expect(200);
    const spot = uniqueSpot();
    const post = (await ana.post({ kind: "adoption", title: "Bob para adoção", description: "Filhote brincalhão.", species: "dog", ...spot }).expect(201)).body as OngPost;
    const { url } = await ana.addPhoto(post.id);
    await ctx.http.delete("/me").set(ana.auth).expect(204);
    expect((await fetch(url)).status).toBe(404);
    const { rows } = await ctx.pool.query("select count(*)::int as n from ong_posts where id = $1", [post.id]);
    expect(rows[0].n).toBe(0);
  });

  it("sem login → 401", async () => {
    await ctx.http.get("/ong-posts").query({ geohash: "75cm3" }).expect(401);
    await ctx.http.get("/me/organization").expect(401);
  });
});
