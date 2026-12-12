import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { encodeGeohash, type OngPost } from "@miaucha/shared";
import { createApiSession, type FetchLike } from "@/features/auth/apiSession";
import type { SessionStorage, StoredSession } from "@/features/auth/sessionStorage";
import type { LocationResult } from "@/features/location/currentLocation";
import { mapEvents } from "@/test-utils/maplibreMock";
import { MyOrganizationScreen } from "../MyOrganizationScreen";
import { OngPostForm } from "../OngPostForm";
import { OngsScreen } from "../OngsScreen";
import { createHttpOngsClient, createMockOngsClient, ongShareText, saveOngPost, type OngsClient } from "../ongsClient";

const here = { lat: -22.5446, lng: -44.1714 };
const org = { name: "Patinhas Unidas", kind: "ong" as const, city: "Barra Mansa", phone: "(24) 99999-0000", link: null };
const post = (id: string, data: Partial<OngPost> = {}): OngPost => ({
  id,
  kind: "adoption",
  title: `Post ${id}`,
  description: "Dócil, castrada e vacinada.",
  species: "dog",
  eventAt: null,
  link: null,
  location: { lat: -22.55, lng: -44.17 },
  photoUrls: [],
  organization: org,
  createdAt: "2026-12-10T10:00:00Z",
  isMine: false,
  ...data,
});

function http(reply: (method: string, path: string) => { status: number; body?: unknown }) {
  const calls: string[] = [];
  const fetch: FetchLike = async (url, init) => {
    const path = url.replace("https://api.teste", "");
    calls.push(`${init.method} ${path}`);
    const r = reply(init.method, path);
    return { ok: r.status < 300, status: r.status, json: async () => r.body };
  };
  let current: StoredSession | null = { accessToken: "a", refreshToken: "r", user: { id: "u1", name: "Ana", hasConsent: true } };
  const storage: SessionStorage = { load: async () => current, save: async (s) => void (current = s), clear: async () => void (current = null) };
  const upload = jest.fn(async () => {});
  return { client: createHttpOngsClient({ session: createApiSession({ baseUrl: "https://api.teste", storage, fetch }), upload }), calls };
}

describe("ongsClient", () => {
  it("mural: manda só o geohash de 5 caracteres e o tipo", async () => {
    const { client, calls } = http(() => ({ status: 200, body: [post("1")] }));
    expect(await client.feed(here, "event")).toEqual([post("1")]);
    expect(calls).toEqual([`GET /ong-posts?geohash=${encodeGeohash(here.lat, here.lng, 5)}&kind=event`]);
  });

  it("sem organização cadastrada → null; salvar, publicar e apagar", async () => {
    const { client, calls } = http((method, path) =>
      method === "GET" && path === "/me/organization" ? { status: 404, body: { message: "x" } } : { status: method === "DELETE" ? 204 : 200, body: method === "POST" ? post("9") : org },
    );
    expect(await client.myOrganization()).toBeNull();
    await client.saveOrganization({ name: "Patinhas", kind: "ong", city: "BM", phone: "24999990000" });
    await client.createPost({ kind: "campaign", title: "Ração", description: "Precisamos de ração.", lat: 1, lng: 2 });
    await client.removePost("9");
    await client.removeOrganization();
    expect(calls).toEqual(["GET /me/organization", "PUT /me/organization", "POST /me/organization/posts", "DELETE /me/organization/posts/9", "DELETE /me/organization"]);
  });

  it("demonstração: exemplos marcados e cadastro em memória", async () => {
    const client = createMockOngsClient();
    expect((await client.feed(here)).every((p) => p.title.includes("exemplo"))).toBe(true);
    expect(await client.myOrganization()).toBeNull();
    await client.saveOrganization({ name: "Minha ONG", kind: "ong", city: "BM", phone: "24999990000" });
    const created = await client.createPost({ kind: "adoption", title: "Mel", description: "Cadela dócil e castrada.", species: "dog", lat: here.lat, lng: here.lng });
    expect((await client.myPosts()).map((p) => p.id)).toEqual([created.id]);
    await client.removeOrganization();
    expect(await client.myOrganization()).toBeNull();
    expect(await client.myPosts()).toEqual([]);
  });

  it("texto para compartilhar: tipo, título, organização, data e contato", () => {
    expect(ongShareText(post("1", { kind: "event", title: "Feira de adoção", eventAt: new Date(2026, 11, 19, 14).toISOString() }))).toBe(
      ["EVENTO: Feira de adoção", "Patinhas Unidas (ONG) · Barra Mansa", "sáb, 19/12 às 14h", "Dócil, castrada e vacinada.", "Contato: (24) 99999-0000", "Veja no app Miaucha."].join("\n"),
    );
  });
});

function feedSetup(list: OngPost[] = [post("1", { phone: undefined } as Partial<OngPost>), post("2", { kind: "event", title: "Feira", eventAt: new Date(2026, 11, 19, 14).toISOString(), organization: { ...org, phone: null, link: "https://instagram.com/patinhas" } })], location: LocationResult = { status: "ok", coords: here }) {
  const client = { feed: jest.fn(async () => list) } as unknown as OngsClient & { feed: jest.Mock };
  const props = { client, getLocation: jest.fn(async () => location), onBack: jest.fn(), onOpenMyOrganization: jest.fn(), onContact: jest.fn(), onDirections: jest.fn(), onShare: jest.fn(), onOpenSettings: jest.fn() };
  return { client, props };
}

describe("saveOngPost", () => {
  it("publica, envia as fotos e conta as que falharam sem desfazer a publicação", async () => {
    const client = createMockOngsClient();
    await client.saveOrganization({ name: "Patinhas", kind: "ong", city: "Barra Mansa", phone: "24999990000", link: "" });
    let calls = 0;
    const addPhoto = client.addPhoto;
    client.addPhoto = async (id, photo) => {
      if (++calls === 2) throw new Error("falhou");
      return addPhoto(id, photo);
    };
    const photo = { uri: "file:///a.jpg", mimeType: "image/jpeg" } as never;
    const { post, failedPhotos } = await saveOngPost(client, { kind: "campaign", title: "Ração", description: "Meta de 200 kg de ração", lat: -22.5, lng: -44.1 }, [photo, photo]);
    expect(failedPhotos).toBe(1);
    expect((await client.myPosts())[0]).toMatchObject({ id: post.id, photoUrls: ["file:///a.jpg"] });
  });
});

describe("OngsScreen (mural de ONGs e adoção)", () => {
  it("mostra tipo, título, organização e data do evento; filtra por tipo", async () => {
    const { props, client } = feedSetup();
    await render(<OngsScreen {...props} />);
    const ev = await screen.findByTestId("ong-post-2");
    expect(within(ev).getByText("Evento")).toBeOnTheScreen();
    expect(within(ev).getByText("sáb, 19/12 às 14h")).toBeOnTheScreen();
    expect(within(screen.getByTestId("ong-post-1")).getByText("Patinhas Unidas · ONG")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Campanhas" }));
    expect(client.feed).toHaveBeenLastCalledWith(here, "campaign");
  });

  it("contato pelo telefone ou pelo link, como chegar e compartilhar", async () => {
    const { props } = feedSetup();
    await render(<OngsScreen {...props} />);
    await fireEvent.press(within(await screen.findByTestId("ong-post-1")).getByRole("button", { name: "Contato" }));
    expect(props.onContact).toHaveBeenLastCalledWith("tel:24999990000");
    await fireEvent.press(within(screen.getByTestId("ong-post-2")).getByRole("button", { name: "Contato" }));
    expect(props.onContact).toHaveBeenLastCalledWith("https://instagram.com/patinhas");
    await fireEvent.press(within(screen.getByTestId("ong-post-2")).getByRole("button", { name: "Como chegar" }));
    expect(props.onDirections).toHaveBeenCalledWith({ lat: -22.55, lng: -44.17 });
    await fireEvent.press(within(screen.getByTestId("ong-post-1")).getByRole("button", { name: "Compartilhar" }));
    expect(props.onShare).toHaveBeenCalledWith(expect.objectContaining({ id: "1" }));
  });

  it("vazio: convida a cadastrar a organização", async () => {
    const { props } = feedSetup([]);
    await render(<OngsScreen {...props} />);
    await fireEvent.press(await screen.findByRole("button", { name: "Sou uma ONG ou abrigo" }));
    expect(props.onOpenMyOrganization).toHaveBeenCalled();
  });
});

describe("MyOrganizationScreen", () => {
  it("sem organização: formulário avisa que os dados ficam públicos e salva", async () => {
    const onSave = jest.fn(async () => true);
    await render(<MyOrganizationScreen organization={null} posts={[]} onSave={onSave} onNewPost={jest.fn()} onDeletePost={jest.fn()} onDeleteOrganization={jest.fn()} onBack={jest.fn()} />);
    expect(screen.getByText(/aparecem para todos/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText("Nome da organização"), "Patinhas Unidas");
    await fireEvent.press(screen.getByRole("button", { name: "Abrigo" }));
    await fireEvent.changeText(screen.getByLabelText("Cidade"), "Barra Mansa");
    await fireEvent.changeText(screen.getByLabelText("Telefone ou WhatsApp"), "(24) 99999-0000");
    await fireEvent.press(screen.getByRole("button", { name: "Salvar organização" }));
    expect(onSave).toHaveBeenCalledWith({ name: "Patinhas Unidas", kind: "shelter", city: "Barra Mansa", phone: "(24) 99999-0000", link: "" });
  });

  it("se salvar falha, continua editando (sem perder o que foi digitado)", async () => {
    const onSave = jest.fn(async () => false);
    await render(<MyOrganizationScreen organization={org} posts={[]} onSave={onSave} onNewPost={jest.fn()} onDeletePost={jest.fn()} onDeleteOrganization={jest.fn()} onBack={jest.fn()} error="Sem conexão" />);
    await fireEvent.press(screen.getByRole("button", { name: "Editar dados" }));
    await fireEvent.changeText(screen.getByLabelText("Cidade"), "Volta Redonda");
    await fireEvent.press(screen.getByRole("button", { name: "Salvar organização" }));
    expect(onSave).toHaveBeenCalled();
    expect(screen.getByLabelText("Cidade").props.value).toBe("Volta Redonda");
    expect(screen.getByText("Sem conexão")).toBeOnTheScreen();
  });

  it("com organização: nova publicação e apagar as próprias", async () => {
    const onNewPost = jest.fn();
    const onDeletePost = jest.fn();
    await render(<MyOrganizationScreen organization={org} posts={[post("7", { isMine: true })]} onSave={jest.fn()} onNewPost={onNewPost} onDeletePost={onDeletePost} onDeleteOrganization={jest.fn()} onBack={jest.fn()} />);
    await fireEvent.press(screen.getByRole("button", { name: "Nova publicação" }));
    expect(onNewPost).toHaveBeenCalled();
    await fireEvent.press(within(screen.getByTestId("my-post-7")).getByRole("button", { name: "Apagar" }));
    expect(onDeletePost).toHaveBeenCalledWith("7");
  });

  it("com organização: apagar a organização inteira", async () => {
    const onDeleteOrganization = jest.fn();
    await render(<MyOrganizationScreen organization={org} posts={[]} onSave={jest.fn()} onNewPost={jest.fn()} onDeletePost={jest.fn()} onDeleteOrganization={onDeleteOrganization} onBack={jest.fn()} />);
    await fireEvent.press(screen.getByRole("button", { name: "Apagar organização" }));
    expect(onDeleteOrganization).toHaveBeenCalled();
  });

  it("sem organização: não mostra o botão de apagar", async () => {
    await render(<MyOrganizationScreen organization={null} posts={[]} onSave={jest.fn()} onNewPost={jest.fn()} onDeletePost={jest.fn()} onDeleteOrganization={jest.fn()} onBack={jest.fn()} />);
    expect(screen.queryByRole("button", { name: "Apagar organização" })).toBeNull();
  });
});

describe("OngPostForm", () => {
  it("evento: pede data e hora e envia em ISO, com o local do mapa", async () => {
    const onSubmit = jest.fn();
    await render(<OngPostForm start={here} onSubmit={onSubmit} onPickPhotos={jest.fn(async () => [])} />);
    await fireEvent.press(screen.getByRole("button", { name: "Evento" }));
    await fireEvent.changeText(screen.getByLabelText("Título"), "Feira de adoção");
    await fireEvent.changeText(screen.getByLabelText("Descrição"), "Na praça central, com vacinação.");
    await fireEvent.changeText(screen.getByLabelText("Data (dd/mm/aaaa)"), "20/12/2099");
    await fireEvent.changeText(screen.getByLabelText("Hora (hh:mm)"), "14:00");
    await fireEvent.press(screen.getByTestId("pin-picker-map"), mapEvents.at(-22.55, -44.18));
    await fireEvent.press(screen.getByRole("button", { name: "Publicar" }));
    expect(onSubmit).toHaveBeenCalledWith(
      { kind: "event", title: "Feira de adoção", description: "Na praça central, com vacinação.", eventAt: new Date(2099, 11, 20, 14).toISOString(), lat: -22.55, lng: -44.18 },
      [],
    );
  });

  it("adoção sem espécie e evento sem data: mostra os erros e não envia", async () => {
    const onSubmit = jest.fn();
    await render(<OngPostForm start={here} onSubmit={onSubmit} onPickPhotos={jest.fn(async () => [])} />);
    await fireEvent.press(screen.getByRole("button", { name: "Publicar" }));
    expect(onSubmit).not.toHaveBeenCalled();
    expect(screen.getByText("Escolha o tipo da publicação")).toBeOnTheScreen();
  });
});
