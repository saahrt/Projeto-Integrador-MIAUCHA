import { fireEvent, render, screen, within } from "@testing-library/react-native";
import { createApiSession, type FetchLike } from "@/features/auth/apiSession";
import type { SessionStorage, StoredSession } from "@/features/auth/sessionStorage";
import { mapEvents } from "@/test-utils/maplibreMock";
import { AbuseReportScreen } from "../AbuseReportScreen";
import { createHttpAbuseClient, createMockAbuseClient } from "../abuseClient";

const here = { lat: -22.5446, lng: -44.1714 };

describe("abuseClient", () => {
  it("HTTP: POST /abuse-reports com descrição e local", async () => {
    const calls: { method: string; path: string; body: unknown }[] = [];
    const fetch: FetchLike = async (url, init) => {
      calls.push({ method: init.method, path: url.replace("https://api.teste", ""), body: JSON.parse(init.body!) });
      return { ok: true, status: 201, json: async () => ({ id: "d1", createdAt: "2026-12-10T10:00:00Z" }) };
    };
    let current: StoredSession | null = { accessToken: "a", refreshToken: "r", user: { id: "u1", name: "Ana", hasConsent: true } };
    const storage: SessionStorage = { load: async () => current, save: async (s) => void (current = s), clear: async () => void (current = null) };
    const client = createHttpAbuseClient({ session: createApiSession({ baseUrl: "https://api.teste", storage, fetch }) });
    const input = { description: "Cachorro sem água", lat: here.lat, lng: here.lng };
    expect(await client.report(input)).toEqual({ id: "d1", createdAt: "2026-12-10T10:00:00Z" });
    expect(calls).toEqual([{ method: "POST", path: "/abuse-reports", body: input }]);
  });

  it("demonstração: valida como a API", async () => {
    await expect(createMockAbuseClient().report({ description: "curto", lat: 0, lng: 0 })).rejects.toThrow("Descreva o que aconteceu");
  });
});

function setup(report = jest.fn(async () => ({ id: "d1", createdAt: "2026-12-10T10:00:00Z" }))) {
  const props = { client: { report }, start: here, onBack: jest.fn(), onCall: jest.fn() };
  return { props, report };
}

describe("AbuseReportScreen", () => {
  it("mostra os canais oficiais e liga pelo número escolhido", async () => {
    const { props } = setup();
    await render(<AbuseReportScreen {...props} />);
    await fireEvent.press(screen.getByRole("button", { name: "Ligar 190" }));
    expect(props.onCall).toHaveBeenCalledWith("tel:190");
    const disque = screen.getByTestId("channel-Disque Denúncia - Linha Verde");
    await fireEvent.press(within(disque).getByRole("button", { name: "Ligar 0300 253 1177" }));
    expect(props.onCall).toHaveBeenLastCalledWith("tel:03002531177");
    expect(screen.getByText(/delegacia mais próxima/)).toBeOnTheScreen();
  });

  it("registra no Miaucha com descrição e local; avisa que não substitui a denúncia oficial", async () => {
    const { props, report } = setup();
    await render(<AbuseReportScreen {...props} />);
    expect(screen.getByText(/não substitui a denúncia aos canais oficiais/)).toBeOnTheScreen();
    await fireEvent.changeText(screen.getByLabelText("O que aconteceu"), "  Cachorro preso sem água há dias  ");
    await fireEvent.press(screen.getByTestId("pin-picker-map"), mapEvents.at(-22.55, -44.18));
    await fireEvent.press(screen.getByRole("button", { name: "Registrar denúncia" }));
    expect(report).toHaveBeenCalledWith({ description: "Cachorro preso sem água há dias", lat: -22.55, lng: -44.18 });
    expect(await screen.findByText(/Denúncia registrada/)).toBeOnTheScreen();
  });

  it("descrição curta: mostra o erro e não envia", async () => {
    const { props, report } = setup();
    await render(<AbuseReportScreen {...props} />);
    await fireEvent.changeText(screen.getByLabelText("O que aconteceu"), "curto");
    await fireEvent.press(screen.getByRole("button", { name: "Registrar denúncia" }));
    expect(report).not.toHaveBeenCalled();
    expect(screen.getByText("Descreva o que aconteceu (pelo menos 10 caracteres)")).toBeOnTheScreen();
  });

  it("erro da API: mostra a mensagem e deixa tentar de novo", async () => {
    const { props } = setup(jest.fn(async () => Promise.reject(new Error("Sem conexão"))));
    await render(<AbuseReportScreen {...props} />);
    await fireEvent.changeText(screen.getByLabelText("O que aconteceu"), "Gato abandonado num terreno");
    await fireEvent.press(screen.getByRole("button", { name: "Registrar denúncia" }));
    expect(await screen.findByText("Sem conexão")).toBeOnTheScreen();
    expect(screen.getByRole("button", { name: "Registrar denúncia" })).toBeOnTheScreen();
  });
});
