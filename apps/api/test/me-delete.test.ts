import type { PublicOccurrence } from "@miaucha/shared";
import type { PhotoStorage } from "../src/storage/photo-storage";
import { PHOTO_STORAGE } from "../src/tokens";
import { chatUser, createChatTestApp, type ChatTestContext, type ChatUser } from "./chat-helpers";
import { closeTestApp, PASSWORD } from "./helpers";

let ctx: ChatTestContext;

beforeAll(async () => {
  ctx = await createChatTestApp();
});

afterEach(() => jest.restoreAllMocks());
afterAll(() => closeTestApp(ctx));

const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9, 8, 7, 6, 5]);
const storage = () => ctx.app.get<PhotoStorage>(PHOTO_STORAGE);
const remove = (u: ChatUser) => ctx.http.delete("/me").set(u.auth);
const count = async (sql: string, params: unknown[]) => (await ctx.pool.query<{ n: number }>(`select count(*)::int as n from ${sql}`, params)).rows[0].n;

/** Envia uma foto para `path` (pet, ocorrência ou conversa) e devolve a URL assinada dela. */
async function addPhoto(u: ChatUser, path: string): Promise<string> {
  const req = await ctx.http.post(`${path}/photos`).set(u.auth).send({ contentType: "image/jpeg" }).expect(201);
  await fetch(req.body.uploadUrl, { method: "PUT", body: new Uint8Array(jpeg), headers: { "Content-Type": "image/jpeg" } });
  return (await ctx.http.post(`${path}/photos/${req.body.photoId}/confirm`).set(u.auth).send().expect(200)).body.url;
}

describe("DELETE /me (NF-01: excluir a conta)", () => {
  it("apaga a conta, os dados ligados a ela e os arquivos das fotos; a outra pessoa continua", async () => {
    const ana = await chatUser(ctx, "Ana");
    const bia = await chatUser(ctx, "Bia");
    const pet = (await ctx.http.post("/pets").set(ana.auth).send({ name: "Thor", species: "dog" }).expect(201)).body;
    const occurrence = await ana.createOccurrence();
    const conversation = await bia.startOk(occurrence.id);
    const urls = [
      await addPhoto(ana, `/pets/${pet.id}`),
      await addPhoto(ana, `/occurrences/${occurrence.id}`),
      await addPhoto(bia, `/conversations/${conversation.id}`),
    ];
    const biaOccurrence: PublicOccurrence = await bia.createOccurrence();
    const biaPhoto = await addPhoto(bia, `/occurrences/${biaOccurrence.id}`);
    await ctx.http.put("/me/location").set(ana.auth).send({ geohash: "6gyf4b" }).expect(204);
    await ctx.http.post("/auth/forgot-password").send({ email: ana.email }).expect(204);
    await ctx.http.post("/auth/login").send({ email: ana.email, password: "errada12345" }).expect(401);

    await remove(ana).expect(204);

    for (const url of urls) expect((await fetch(url)).status).toBe(404);
    const id = ana.user.id;
    expect(await count("users where id = $1", [id])).toBe(0);
    expect(await count("pets where owner_id = $1", [id])).toBe(0);
    expect(await count("occurrences where author_id = $1", [id])).toBe(0);
    expect(await count("conversations where author_id = $1 or requester_id = $1", [id])).toBe(0);
    expect(await count("user_locations where user_id = $1", [id])).toBe(0);
    for (const table of ["email_codes", "password_reset_codes", "login_attempts"]) {
      expect({ table, n: await count(`${table} where lower(email) = $1`, [ana.email]) }).toEqual({ table, n: 0 });
    }
    expect((await fetch(biaPhoto)).status).toBe(200);
    await ctx.http.get(`/occurrences/${biaOccurrence.id}`).set(bia.auth).expect(200);
  });

  it("depois de excluir: não entra, não renova a sessão e o e-mail pode ser cadastrado de novo", async () => {
    const ana = await chatUser(ctx);
    const session = (await ctx.http.post("/auth/login").send({ email: ana.email, password: PASSWORD }).expect(200)).body;
    await remove(ana).expect(204);
    await ctx.http.post("/auth/refresh").send({ refreshToken: session.refreshToken }).expect(401);
    await ctx.http.post("/auth/login").send({ email: ana.email, password: PASSWORD }).expect(401);
    await ctx.http.get("/me").set(ana.auth).expect(401);
    await ctx.http.post("/auth/signup").send({ name: "Ana", email: ana.email, password: PASSWORD }).expect(201);
  });

  it("foto enviada e nunca confirmada também sai do storage", async () => {
    const ana = await chatUser(ctx);
    const occurrence = await ana.createOccurrence();
    const req = await ctx.http.post(`/occurrences/${occurrence.id}/photos`).set(ana.auth).send({ contentType: "image/jpeg" }).expect(201);
    await fetch(req.body.uploadUrl, { method: "PUT", body: new Uint8Array(jpeg), headers: { "Content-Type": "image/jpeg" } });
    const { rows } = await ctx.pool.query("select object_key from occurrence_photos where id = $1", [req.body.photoId]);
    const pending = `pending/${rows[0].object_key}`;
    expect(await storage().stat(pending)).not.toBeNull();
    await remove(ana).expect(204);
    expect(await storage().stat(pending)).toBeNull();
  });

  it("se o storage falhar, a conta não é apagada e dá para tentar de novo", async () => {
    const ana = await chatUser(ctx);
    const occurrence = await ana.createOccurrence();
    const url = await addPhoto(ana, `/occurrences/${occurrence.id}`);
    jest.spyOn(storage(), "delete").mockRejectedValueOnce(new Error("storage fora do ar"));
    const res = await remove(ana).expect(503);
    expect(res.body.message).toBe("Não foi possível excluir a conta agora. Tente de novo em instantes.");
    await ctx.http.get("/me").set(ana.auth).expect(200);
    await remove(ana).expect(204);
    expect((await fetch(url)).status).toBe(404);
  });

  it("denúncia feita por quem saiu continua, sem o vínculo com a pessoa", async () => {
    const ana = await chatUser(ctx);
    const bia = await chatUser(ctx);
    const conversation = await ana.startOk((await bia.createOccurrence()).id);
    await ana.report(conversation.id, { reason: "scam" }).expect(204);
    await remove(ana).expect(204);
    const { rows } = await ctx.pool.query("select reporter_id, conversation_id, reason from chat_reports where reported_id = $1", [bia.user.id]);
    expect(rows).toEqual([{ reporter_id: null, conversation_id: null, reason: "scam" }]);
  });

  it("sem login → 401", async () => {
    await ctx.http.delete("/me").expect(401);
  });
});
