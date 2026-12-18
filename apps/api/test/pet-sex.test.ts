import type { LatLng, MyPet, PublicOccurrence } from "@miaucha/shared";
import { closeTestApp, createTestApp, signUpVerified, type TestContext } from "./helpers";

let ctx: TestContext;

beforeAll(async () => {
  ctx = await createTestApp();
});

afterAll(() => closeTestApp(ctx));

function uniqueSpot(): LatLng {
  const round6 = (n: number) => Math.round(n * 1e6) / 1e6;
  return { lat: round6(-50 + Math.random() * 100), lng: round6(-170 + Math.random() * 340) };
}

async function tutor() {
  const { body } = await signUpVerified(ctx);
  const auth = { Authorization: `Bearer ${body.accessToken}` };
  return {
    pet: (data: object) => ctx.http.post("/pets").set(auth).send(data),
    editPet: (id: string, data: object) => ctx.http.patch(`/pets/${id}`).set(auth).send(data),
    occurrence: (data: object) => ctx.http.post("/occurrences").set(auth).send({ type: "seen", species: "cat", ...uniqueSpot(), ...data }),
    editOccurrence: (id: string, data: object) => ctx.http.patch(`/occurrences/${id}`).set(auth).send(data),
  };
}

describe("sexo do animal", () => {
  it("pet: grava, devolve e edita; sem o campo (app antigo) fica \"unknown\" e a edição não apaga", async () => {
    const ana = await tutor();
    const mel = (await ana.pet({ name: "Mel", species: "dog", sex: "female" }).expect(201)).body as MyPet;
    expect(mel.sex).toBe("female");
    const rex = (await ana.pet({ name: "Rex", species: "dog" }).expect(201)).body as MyPet;
    expect(rex.sex).toBe("unknown");
    expect(((await ana.editPet(rex.id, { name: "Rex", species: "dog", sex: "male" }).expect(200)).body as MyPet).sex).toBe("male");
    expect(((await ana.editPet(rex.id, { name: "Rex II", species: "dog" }).expect(200)).body as MyPet).sex).toBe("male");
    expect((await ana.pet({ name: "X", species: "dog", sex: "m" }).expect(400)).body.errors.sex).toBe("Escolha o sexo do animal");
  });

  it("ocorrência: grava e devolve no público; edição sem o campo mantém", async () => {
    const ana = await tutor();
    const seen = (await ana.occurrence({ sex: "male" }).expect(201)).body as PublicOccurrence;
    expect(seen.sex).toBe("male");
    expect(((await ana.occurrence({}).expect(201)).body as PublicOccurrence).sex).toBe("unknown");
    const edited = (await ana.editOccurrence(seen.id, { species: "cat", sex: "female" }).expect(200)).body as PublicOccurrence;
    expect(edited.sex).toBe("female");
    expect(((await ana.editOccurrence(seen.id, { species: "cat" }).expect(200)).body as PublicOccurrence).sex).toBe("female");
    await ana.occurrence({ sex: "?" }).expect(400);
  });

  it("registrar meu pet como perdido leva o sexo do cadastro", async () => {
    const ana = await tutor();
    const mel = (await ana.pet({ name: "Mel", species: "dog", sex: "female" }).expect(201)).body as MyPet;
    const lost = (await ana.occurrence({ type: "lost", species: "", petName: "", petId: mel.id }).expect(201)).body as PublicOccurrence;
    expect(lost.sex).toBe("female");
  });
});
