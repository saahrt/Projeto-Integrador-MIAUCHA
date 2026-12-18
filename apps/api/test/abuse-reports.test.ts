import { closeTestApp, createTestApp, signUpVerified, type TestContext } from "./helpers";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestApp();
});

afterAll(() => closeTestApp(ctx));

async function user() {
  const { body } = await signUpVerified(ctx);
  return { id: body.user.id, auth: { Authorization: `Bearer ${body.accessToken}` } };
}

describe("POST /abuse-reports (denúncia de maus-tratos registrada no Miaucha)", () => {
  it("grava para a equipe acompanhar e responde só com o protocolo (nada de dado pessoal)", async () => {
    const ana = await user();
    const res = await ctx.http
      .post("/abuse-reports")
      .set(ana.auth)
      .send({ description: "  Cachorro preso em corrente curta, sem água  ", lat: -22.5446, lng: -44.1714 })
      .expect(201);
    expect(res.body).toEqual({ id: expect.any(String), createdAt: expect.any(String) });
    const { rows } = await ctx.pool.query(
      "select reporter_id, description, status, st_y(location::geometry) as lat, st_x(location::geometry) as lng from abuse_reports where id = $1",
      [res.body.id],
    );
    expect(rows).toEqual([{ reporter_id: ana.id, description: "Cachorro preso em corrente curta, sem água", status: "pending", lat: -22.5446, lng: -44.1714 }]);
  });

  it("dados inválidos → 400 com o erro de cada campo", async () => {
    const ana = await user();
    const res = await ctx.http.post("/abuse-reports").set(ana.auth).send({ description: "curto", lat: 999, lng: 0 }).expect(400);
    expect(res.body.errors).toEqual({ description: expect.any(String), location: expect.any(String) });
  });

  it("não existe rota para ler denúncias (não ficam públicas)", async () => {
    const ana = await user();
    await ctx.http.get("/abuse-reports").set(ana.auth).expect(404);
  });

  it("a denúncia continua se a conta de quem denunciou for excluída", async () => {
    const ana = await user();
    const { body } = await ctx.http.post("/abuse-reports").set(ana.auth).send({ description: "Gato abandonado num terreno", lat: -22.5, lng: -44.1 }).expect(201);
    await ctx.http.delete("/me").set(ana.auth).expect(204);
    const { rows } = await ctx.pool.query("select reporter_id from abuse_reports where id = $1", [body.id]);
    expect(rows).toEqual([{ reporter_id: null }]);
  });

  it("sem login → 401", async () => {
    await ctx.http.post("/abuse-reports").send({ description: "Gato abandonado num terreno", lat: -22.5, lng: -44.1 }).expect(401);
  });
});
