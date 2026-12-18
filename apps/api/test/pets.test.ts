import type { Pool } from "pg";
import type { PhotoStorage } from "../src/storage/photo-storage";
import { PG_POOL, PHOTO_STORAGE } from "../src/tokens";
import { S3PhotoStorage } from "../src/storage/s3-photo-storage";
import { closeTestApp, createTestApp, expectNoPrivateData, signUpVerified, storageConfigFromEnv, type TestContext } from "./helpers";

let ctx: TestContext;
const storage = new S3PhotoStorage(storageConfigFromEnv());

beforeAll(async () => {
  ctx = await createTestApp();
});

afterAll(() => closeTestApp(ctx));

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9, 8, 7, 6, 5]);
const thor = { name: "Thor", species: "dog", breed: "Golden Retriever" };

async function tutor() {
  const { body } = await signUpVerified(ctx);
  const auth = { Authorization: `Bearer ${body.accessToken}` };
  return {
    auth,
    createPet: async (pet: object = thor) => (await ctx.http.post("/pets").set(auth).send(pet).expect(201)).body,
    requestUpload: (petId: string, contentType = "image/jpeg") =>
      ctx.http.post(`/pets/${petId}/photos`).set(auth).send({ contentType }),
    confirm: (petId: string, photoId: string) => ctx.http.post(`/pets/${petId}/photos/${photoId}/confirm`).set(auth).send(),
    myPets: async () => (await ctx.http.get("/me/pets").set(auth).expect(200)).body,
  };
}

async function put(uploadUrl: string, body: Buffer, contentType = "image/jpeg") {
  const res = await fetch(uploadUrl, { method: "PUT", body: new Uint8Array(body), headers: { "Content-Type": contentType } });
  expect(res.status).toBe(200);
}

/** Pede a URL, envia a foto direto ao storage e confirma. */
async function addPhoto(t: Awaited<ReturnType<typeof tutor>>, petId: string, body = jpeg) {
  const req = await t.requestUpload(petId).expect(201);
  await put(req.body.uploadUrl, body);
  return t.confirm(petId, req.body.photoId).expect(200);
}

describe("POST /pets", () => {
  it("cria o pet do usuário logado", async () => {
    const t = await tutor();
    const res = await ctx.http.post("/pets").set(t.auth).send({ ...thor, color: " Dourado " }).expect(201);
    expect(res.body).toEqual({
      id: expect.any(String),
      name: "Thor",
      species: "dog",
      sex: "unknown",
      breed: "Golden Retriever",
      color: "Dourado",
      approxAge: null,
      photos: [],
    });
    expectNoPrivateData(res.body);
  });

  it("dados inválidos → 400 com as mensagens de validatePet", async () => {
    const t = await tutor();
    const res = await ctx.http.post("/pets").set(t.auth).send({ name: "", species: "peixe" }).expect(400);
    expect(res.body.errors).toEqual({ name: "Informe o nome do pet", species: "Escolha a espécie do animal" });
  });

  it("sem login → 401", async () => {
    await ctx.http.post("/pets").send(thor).expect(401);
  });
});

describe("GET /me/pets", () => {
  it("lista só os pets do usuário, do mais novo para o mais antigo", async () => {
    const ana = await tutor();
    const bia = await tutor();
    await ana.createPet({ name: "Thor", species: "dog" });
    await ana.createPet({ name: "Mia", species: "cat" });
    await bia.createPet({ name: "Rex", species: "dog" });

    expect((await ana.myPets()).map((p: { name: string }) => p.name)).toEqual(["Mia", "Thor"]);
    expect(await (await tutor()).myPets()).toEqual([]);
  });

  it("sem login → 401", async () => {
    await ctx.http.get("/me/pets").expect(401);
  });
});

describe("fotos do pet (upload por URL assinada)", () => {
  it("fluxo completo: pede URL, envia direto ao storage, confirma e a foto aparece com URL assinada", async () => {
    const t = await tutor();
    const pet = await t.createPet();

    const req = await t.requestUpload(pet.id).expect(201);
    expect(req.body).toEqual({ photoId: expect.any(String), uploadUrl: expect.any(String), expiresInSeconds: 300 });
    await put(req.body.uploadUrl, jpeg);
    const confirmed = await t.confirm(pet.id, req.body.photoId).expect(200);
    expect(confirmed.body).toEqual({ id: req.body.photoId, url: expect.any(String) });

    const [listed] = await t.myPets();
    expect(listed.photos).toEqual([{ id: req.body.photoId, url: expect.any(String) }]);
    const download = await fetch(listed.photos[0].url);
    expect(Buffer.from(await download.arrayBuffer())).toEqual(jpeg);
  });

  it("NF-05: toda URL de foto devolvida é assinada e expira", async () => {
    const t = await tutor();
    const pet = await t.createPet();
    await addPhoto(t, pet.id);

    const [listed] = await t.myPets();
    const url = new URL(listed.photos[0].url);
    expect(url.searchParams.get("X-Amz-Signature")).toBeTruthy();
    expect(Number(url.searchParams.get("X-Amz-Expires"))).toBeLessThanOrEqual(3600);

    const unsigned = await fetch(`${url.origin}${url.pathname}`);
    expect(unsigned.status).toBe(403);
  });

  it("foto pedida mas não enviada não aparece na lista, e confirmar antes do envio → 400", async () => {
    const t = await tutor();
    const pet = await t.createPet();
    const req = await t.requestUpload(pet.id).expect(201);

    expect((await t.myPets())[0].photos).toEqual([]);
    const res = await t.confirm(pet.id, req.body.photoId).expect(400);
    expect(res.body.message).toBe("A foto ainda não foi enviada");
  });

  it("tipo de arquivo não aceito → 400", async () => {
    const t = await tutor();
    const pet = await t.createPet();
    const res = await t.requestUpload(pet.id, "image/gif").expect(400);
    expect(res.body.message).toBe("Envie uma foto JPG, PNG ou WebP");
  });

  it("foto maior que 10 MB → 400 na confirmação e o arquivo é apagado do storage", async () => {
    const t = await tutor();
    const pet = await t.createPet();
    const req = await t.requestUpload(pet.id).expect(201);
    await put(req.body.uploadUrl, Buffer.alloc(10 * 1024 * 1024 + 1));

    const res = await t.confirm(pet.id, req.body.photoId).expect(400);
    expect(res.body.message).toBe("A foto passa de 10 MB");
    const key = new URL(req.body.uploadUrl).pathname.split("/").slice(2).join("/");
    expect(await storage.stat(key)).toBeNull();
    await t.confirm(pet.id, req.body.photoId).expect(404);
  });

  it("enviar de novo pela mesma URL depois de confirmar não troca a foto já conferida", async () => {
    const t = await tutor();
    const pet = await t.createPet();
    const req = await t.requestUpload(pet.id).expect(201);
    await put(req.body.uploadUrl, jpeg);
    await t.confirm(pet.id, req.body.photoId).expect(200);

    await put(req.body.uploadUrl, Buffer.from("File not found"));
    await t.confirm(pet.id, req.body.photoId).expect(200);

    const [listed] = await t.myPets();
    const download = await fetch(listed.photos[0].url);
    expect(Buffer.from(await download.arrayBuffer())).toEqual(jpeg);
  });

  it("confirmar de novo depois de uma falha no meio (cópia feita, pendente já apagado) → 200", async () => {
    const t = await tutor();
    const pet = await t.createPet();
    const req = await t.requestUpload(pet.id).expect(201);
    await put(req.body.uploadUrl, jpeg);
    const pending = new URL(req.body.uploadUrl).pathname.split("/").slice(2).join("/");
    await storage.copy(pending, pending.replace(/^pending\//, ""));
    await storage.delete(pending);

    await t.confirm(pet.id, req.body.photoId).expect(200);
    expect((await t.myPets())[0].photos).toEqual([{ id: req.body.photoId, url: expect.any(String) }]);
  });

  it("a conferência no storage não segura conexão do banco (o pool pequeno do Supabase não esgota)", async () => {
    const t = await tutor();
    const pet = await t.createPet();
    const req = await t.requestUpload(pet.id).expect(201);
    await put(req.body.uploadUrl, jpeg);
    const pool = ctx.app.get<Pool>(PG_POOL);
    const storage = ctx.app.get<PhotoStorage>(PHOTO_STORAGE);
    const busy: number[] = [];
    for (const method of ["stat", "copy", "readHead", "delete"] as const) {
      const original = storage[method].bind(storage) as (...args: unknown[]) => Promise<unknown>;
      jest.spyOn(storage, method).mockImplementation((async (...args: unknown[]) => {
        busy.push(pool.totalCount - pool.idleCount);
        return original(...args);
      }) as never);
    }
    try {
      await t.confirm(pet.id, req.body.photoId).expect(200);
    } finally {
      jest.restoreAllMocks();
    }
    expect(busy.length).toBeGreaterThan(0);
    expect(Math.max(...busy)).toBe(0);
  });

  it("dois confirms ao mesmo tempo → os dois 200", async () => {
    const t = await tutor();
    const pet = await t.createPet();
    const req = await t.requestUpload(pet.id).expect(201);
    await put(req.body.uploadUrl, jpeg);
    const [a, b] = await Promise.all([t.confirm(pet.id, req.body.photoId), t.confirm(pet.id, req.body.photoId)]);
    expect([a.status, b.status]).toEqual([200, 200]);
  });

  it("no máximo 5 fotos por pet", async () => {
    const t = await tutor();
    const pet = await t.createPet();
    for (let i = 0; i < 5; i++) await addPhoto(t, pet.id);

    const res = await t.requestUpload(pet.id).expect(400);
    expect(res.body.message).toBe("Cada pet pode ter até 5 fotos");
  });

  it("pet de outra pessoa ou id inválido → 404 (não revela que existe)", async () => {
    const ana = await tutor();
    const bia = await tutor();
    const pet = await ana.createPet();
    const req = await ana.requestUpload(pet.id).expect(201);

    await bia.requestUpload(pet.id).expect(404);
    await bia.confirm(pet.id, req.body.photoId).expect(404);
    await ana.requestUpload("nao-e-uuid").expect(404);
    await ana.confirm(pet.id, "nao-e-uuid").expect(404);
  });
});

describe("conteúdo da foto", () => {
  it("arquivo que não é imagem (mesmo declarado como JPEG) → 400 e é apagado do storage", async () => {
    const t = await tutor();
    const pet = await t.createPet();
    const req = await t.requestUpload(pet.id).expect(201);
    await put(req.body.uploadUrl, Buffer.from("File not found"));

    const res = await t.confirm(pet.id, req.body.photoId).expect(400);
    expect(res.body.message).toBe("O arquivo enviado não é uma imagem válida");
    const key = new URL(req.body.uploadUrl).pathname.split("/").slice(2).join("/");
    expect(await storage.stat(key)).toBeNull();
    expect((await t.myPets())[0].photos).toEqual([]);
  });

  it("PNG declarado como JPEG → 400", async () => {
    const t = await tutor();
    const pet = await t.createPet();
    const req = await t.requestUpload(pet.id, "image/jpeg").expect(201);
    await put(req.body.uploadUrl, Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]));
    await t.confirm(pet.id, req.body.photoId).expect(400);
  });
});

describe("GET /pets/:id", () => {
  it("devolve o pet do dono com as fotos confirmadas (URLs assinadas novas)", async () => {
    const t = await tutor();
    const pet = await t.createPet({ ...thor, color: "Dourado", approxAge: "3 anos" });
    await addPhoto(t, pet.id);

    const res = await ctx.http.get(`/pets/${pet.id}`).set(t.auth).expect(200);
    expect(res.body).toEqual({
      id: pet.id,
      name: "Thor",
      species: "dog",
      sex: "unknown",
      breed: "Golden Retriever",
      color: "Dourado",
      approxAge: "3 anos",
      photos: [{ id: expect.any(String), url: expect.stringContaining("X-Amz-Signature") }],
    });
    expectNoPrivateData(res.body);
  });

  it("pet de outra pessoa, inexistente ou id inválido → 404; sem login → 401", async () => {
    const ana = await tutor();
    const bia = await tutor();
    const pet = await ana.createPet();
    await ctx.http.get(`/pets/${pet.id}`).set(bia.auth).expect(404);
    await ctx.http.get("/pets/00000000-0000-0000-0000-000000000000").set(ana.auth).expect(404);
    await ctx.http.get("/pets/nao-e-uuid").set(ana.auth).expect(404);
    await ctx.http.get(`/pets/${pet.id}`).expect(401);
  });
});

describe("editar pet", () => {
  it("PATCH /pets/:id atualiza os dados (campos vazios viram null) e devolve o pet", async () => {
    const t = await tutor();
    const pet = await t.createPet({ ...thor, color: "Dourado" });
    const res = await ctx.http
      .patch(`/pets/${pet.id}`)
      .set(t.auth)
      .send({ name: " Thor Jr ", species: "dog", breed: "", color: "Caramelo", approxAge: "4 anos" })
      .expect(200);
    expect(res.body).toMatchObject({ id: pet.id, name: "Thor Jr", breed: null, color: "Caramelo", approxAge: "4 anos" });
    expect((await t.myPets())[0].name).toBe("Thor Jr");
  });

  it("dados inválidos → 400; pet de outra pessoa → 404", async () => {
    const ana = await tutor();
    const bia = await tutor();
    const pet = await ana.createPet();
    const bad = await ctx.http.patch(`/pets/${pet.id}`).set(ana.auth).send({ name: "", species: "dog" }).expect(400);
    expect(bad.body.errors).toEqual({ name: "Informe o nome do pet" });
    await ctx.http.patch(`/pets/${pet.id}`).set(bia.auth).send(thor).expect(404);
  });

  it("DELETE /pets/:id/photos/:photoId remove a foto e o arquivo; abre vaga para outra", async () => {
    const t = await tutor();
    const pet = await t.createPet();
    for (let i = 0; i < 5; i++) await addPhoto(t, pet.id);
    const [listed] = await t.myPets();
    const removed = listed.photos[0];
    const key = new URL(removed.url).pathname.split("/").slice(2).join("/");

    await ctx.http.delete(`/pets/${pet.id}/photos/${removed.id}`).set(t.auth).expect(204);
    expect((await t.myPets())[0].photos.map((p: { id: string }) => p.id)).not.toContain(removed.id);
    expect(await storage.stat(key)).toBeNull();
    await addPhoto(t, pet.id);
  });

  it("foto também usada por uma ocorrência criada a partir do pet: some do pet, mas o arquivo continua", async () => {
    const t = await tutor();
    const pet = await t.createPet();
    const photo = (await addPhoto(t, pet.id)).body;
    const occurrence = (
      await ctx.http.post("/occurrences").set(t.auth).send({ type: "lost", species: "dog", petName: "Thor", lat: -22.9, lng: -43.2, petId: pet.id }).expect(201)
    ).body;

    await ctx.http.delete(`/pets/${pet.id}/photos/${photo.id}`).set(t.auth).expect(204);

    const detail = await ctx.http.get(`/occurrences/${occurrence.id}`).set(t.auth).expect(200);
    expect(detail.body.photoUrls).toHaveLength(1);
    expect((await fetch(detail.body.photoUrls[0])).status).toBe(200);
  });

  it("apagar foto de pet de outra pessoa → 404", async () => {
    const ana = await tutor();
    const bia = await tutor();
    const pet = await ana.createPet();
    const photo = (await addPhoto(ana, pet.id)).body;
    await ctx.http.delete(`/pets/${pet.id}/photos/${photo.id}`).set(bia.auth).expect(404);
    await ctx.http.delete(`/pets/${pet.id}/photos/nao-e-uuid`).set(ana.auth).expect(404);
  });
});

describe("pets de outras espécies", () => {
  it("aceita pássaro, coelho, roedor, réptil e outro animal; recusa espécie desconhecida", async () => {
    const t = await tutor();
    for (const species of ["bird", "rabbit", "rodent", "reptile", "other"]) {
      const res = await ctx.http.post("/pets").set(t.auth).send({ name: "Bicho", species }).expect(201);
      expect(res.body.species).toBe(species);
    }
    const bad = await ctx.http.post("/pets").set(t.auth).send({ name: "Bicho", species: "dragon" }).expect(400);
    expect(bad.body.errors).toEqual({ species: "Escolha a espécie do animal" });
  });
});
