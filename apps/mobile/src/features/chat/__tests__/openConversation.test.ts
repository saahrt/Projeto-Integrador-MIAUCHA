import { openConversation } from "../openConversation";

describe("openConversation (qual conversa está na tela)", () => {
  afterEach(() => openConversation.clear(openConversation.current() ?? ""));

  it("guarda a conversa aberta e só limpa se ainda for a mesma", () => {
    openConversation.set("c1");
    expect(openConversation.current()).toBe("c1");
    openConversation.set("c2");
    openConversation.clear("c1"); // a tela antiga desmontou depois da nova abrir
    expect(openConversation.current()).toBe("c2");
    openConversation.clear("c2");
    expect(openConversation.current()).toBeNull();
  });
});
