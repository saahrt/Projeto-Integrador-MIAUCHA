import { PET_SEXES, isPetSex, petSexLabel } from "../sex";
import { validatePet } from "../pets";
import { validateOccurrence, type OccurrenceInput } from "../occurrences";

describe("sexo do animal", () => {
  it("macho, fêmea ou não sei, com rótulo em português", () => {
    expect(PET_SEXES).toEqual(["male", "female", "unknown"]);
    expect(PET_SEXES.map(petSexLabel)).toEqual(["Macho", "Fêmea", "Não sei"]);
    expect(isPetSex("female")).toBe(true);
    expect(isPetSex("f")).toBe(false);
  });

  it("pet: sexo é opcional, mas se vier precisa ser válido", () => {
    const pet = { name: "Mel", species: "dog" as const, breed: "", color: "", approxAge: "" };
    expect(validatePet(pet)).toEqual({});
    expect(validatePet({ ...pet, sex: "female" })).toEqual({});
    expect(validatePet({ ...pet, sex: "x" as never }).sex).toBe("Escolha o sexo do animal");
  });

  it("ocorrência: sexo é opcional, mas se vier precisa ser válido", () => {
    const occ: OccurrenceInput = { type: "seen", species: "cat", petName: "", breed: "", color: "", description: "", approxAddress: "", lat: -22.5, lng: -44.1 };
    expect(validateOccurrence(occ)).toEqual({});
    expect(validateOccurrence({ ...occ, sex: "male" })).toEqual({});
    expect(validateOccurrence({ ...occ, sex: "x" as never }).sex).toBe("Escolha o sexo do animal");
  });
});
