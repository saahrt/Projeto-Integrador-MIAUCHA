import { fireEvent, render, screen, within } from "@testing-library/react-native";
import type { LocationResult } from "@/features/location/currentLocation";
import type { NearbyService, ServicesClient } from "../servicesClient";
import { ServicesScreen } from "../ServicesScreen";

const here = { lat: -22.5446, lng: -44.1714 };

const item = (id: string, data: Partial<NearbyService> = {}): NearbyService => ({
  id,
  kind: "vet",
  name: `Clínica ${id}`,
  location: { lat: -22.55, lng: -44.17 },
  address: "Rua A, 10",
  phone: null,
  website: null,
  openingHours: null,
  source: "osm",
  distanceMeters: 1200,
  ...data,
});

function setup(list: NearbyService[] = [item("1", { phone: "+55 24 3333 1180", website: "https://vet.example", openingHours: "Mo-Sa 08:00-18:00" }), item("2", { kind: "petshop", name: "Pet House", source: "community", distanceMeters: 300 })], location: LocationResult = { status: "ok", coords: here }) {
  const client = { nearby: jest.fn(async () => list) } as unknown as ServicesClient & { nearby: jest.Mock };
  const props = {
    client,
    getLocation: jest.fn(async () => location),
    onBack: jest.fn(),
    onSuggest: jest.fn(),
    onDirections: jest.fn(),
    onCall: jest.fn(),
    onOpenWebsite: jest.fn(),
    onOpenSettings: jest.fn(),
  };
  return { props, client };
}

describe("ServicesScreen (diretório de serviços pet)", () => {
  it("lista os estabelecimentos perto com tipo, distância, endereço e horário em português", async () => {
    const { props, client } = setup();
    await render(<ServicesScreen {...props} />);
    expect(await screen.findByText("Clínica 1")).toBeOnTheScreen();
    expect(client.nearby).toHaveBeenCalledWith(here, undefined);
    const card = screen.getByTestId("service-1");
    expect(within(card).getByText("Veterinária")).toBeOnTheScreen();
    expect(within(card).getByText("1,2 km")).toBeOnTheScreen();
    expect(within(card).getByText("Rua A, 10")).toBeOnTheScreen();
    expect(within(card).getByText("Seg a sáb, 8h às 18h")).toBeOnTheScreen();
    expect(within(screen.getByTestId("service-2")).getByText("Indicado pela comunidade")).toBeOnTheScreen();
    expect(screen.getByText("Dados de estabelecimentos: © colaboradores do OpenStreetMap")).toBeOnTheScreen();
  });

  it("os botões aparecem só com o dado: como chegar (local exato), ligar e site", async () => {
    const { props } = setup();
    await render(<ServicesScreen {...props} />);
    const card = await screen.findByTestId("service-1");
    await fireEvent.press(within(card).getByRole("button", { name: "Como chegar" }));
    expect(props.onDirections).toHaveBeenCalledWith({ lat: -22.55, lng: -44.17 });
    await fireEvent.press(within(card).getByRole("button", { name: "Ligar" }));
    expect(props.onCall).toHaveBeenCalledWith("+55 24 3333 1180");
    await fireEvent.press(within(card).getByRole("button", { name: "Site" }));
    expect(props.onOpenWebsite).toHaveBeenCalledWith("https://vet.example");
    const other = screen.getByTestId("service-2");
    expect(within(other).queryByRole("button", { name: "Ligar" })).toBeNull();
    expect(within(other).queryByRole("button", { name: "Site" })).toBeNull();
  });

  it("filtra por tipo e volta pelo botão do cabeçalho", async () => {
    const { props, client } = setup();
    await render(<ServicesScreen {...props} />);
    await screen.findByText("Clínica 1");
    await fireEvent.press(screen.getByRole("button", { name: "Abrigo e ONG" }));
    expect(client.nearby).toHaveBeenLastCalledWith(here, "shelter");
    await fireEvent.press(screen.getByRole("button", { name: "Voltar" }));
    expect(props.onBack).toHaveBeenCalled();
  });

  it("vazio: convida a indicar um estabelecimento", async () => {
    const { props } = setup([]);
    await render(<ServicesScreen {...props} />);
    await fireEvent.press(await screen.findByRole("button", { name: "Indicar um estabelecimento" }));
    expect(props.onSuggest).toHaveBeenCalled();
  });

  it("sem localização: explica e deixa tentar de novo", async () => {
    const { props, client } = setup(undefined, { status: "denied", canAskAgain: true });
    await render(<ServicesScreen {...props} />);
    expect(await screen.findByText(/mostrar os serviços perto de você/)).toBeOnTheScreen();
    expect(client.nearby).not.toHaveBeenCalled();
  });

  it("erro da API: mensagem e tentar de novo", async () => {
    const { props, client } = setup();
    client.nearby.mockRejectedValueOnce(new Error("Sem conexão"));
    await render(<ServicesScreen {...props} />);
    expect(await screen.findByText("Sem conexão")).toBeOnTheScreen();
    await fireEvent.press(screen.getByRole("button", { name: "Tentar de novo" }));
    expect(await screen.findByText("Clínica 1")).toBeOnTheScreen();
  });
});
