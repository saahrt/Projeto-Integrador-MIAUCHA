import { fireEvent, render, screen } from "@testing-library/react-native";
import { cameraCommands, mapEvents } from "@/test-utils/maplibreMock";
import { pickOnMap } from "@/test-utils/pinPicker";
import { boundsToRegion } from "../region";
import { PinPicker } from "../PinPicker";

const initialRegion = (testID = "pin-picker-map") =>
  boundsToRegion(
    screen.getAllByTestId("map-camera").find((camera) => camera.parent?.props.testID === testID || hasAncestor(camera, testID))!
      .props.initialViewState.bounds,
  );

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- árvore do RNTL
function hasAncestor(node: any, testID: string): boolean {
  for (let n = node.parent; n; n = n.parent) if (n.props?.testID === testID) return true;
  return false;
}

const value = { lat: -23.55, lng: -46.63 };

async function setup(v: typeof value | null = value) {
  const onChange = jest.fn();
  await render(<PinPicker value={v} center={value} onChange={onChange} />);
  return { onChange };
}

beforeEach(() => cameraCommands.fitBounds.mockClear());

// A primeira renderização carrega mapa, ícones e imagens; com a suíte inteira em paralelo passa de 5 s.
jest.setTimeout(15_000);

describe("PinPicker: prévia no formulário", () => {
  it("mostra o ponto num mapa parado, que não disputa o gesto com a rolagem da tela", async () => {
    await setup();
    expect(initialRegion().latitude).toBeCloseTo(-23.55);
    expect(initialRegion().longitude).toBeCloseTo(-46.63);
    const map = screen.getByTestId("pin-picker-map");
    expect(map.props.dragPan).toBe(false);
    expect(map.props.touchZoom).toBe(false);
    expect(map.props.doubleTapZoom).toBe(false);
    expect(map.props.onPress).toBeUndefined();
    const marker = screen.getByTestId("pin-picker-marker");
    expect(marker.props.lngLat).toEqual([-46.63, -23.55]);
    expect(marker.props.draggable).toBeFalsy();
  });

  it("explica que no mapa público aparece uma região aproximada", async () => {
    await setup();
    expect(screen.getByText(/região aproximada \(~150 m\)/)).toBeOnTheScreen();
  });

  it("se o valor muda por fora (ex.: localização nova), recentraliza a prévia", async () => {
    const onChange = jest.fn();
    await render(<PinPicker value={value} onChange={onChange} />);
    await screen.rerender(<PinPicker value={{ lat: -22.9, lng: -43.2 }} onChange={onChange} />);
    expect(cameraCommands.fitBounds).toHaveBeenCalledWith(expect.any(Array), { duration: 300 });
    const target = boundsToRegion(cameraCommands.fitBounds.mock.calls[0][0]);
    expect(target.latitude).toBeCloseTo(-22.9);
    expect(target.longitude).toBeCloseTo(-43.2);
  });

  it("o valor escolhido no mapa em tela cheia não recentraliza a prévia de novo", async () => {
    const { onChange } = await setup();
    await pickOnMap(-23.551, -46.632);
    cameraCommands.fitBounds.mockClear();
    await screen.rerender(<PinPicker value={{ lat: -23.551, lng: -46.632 }} center={value} onChange={onChange} />);
    expect(cameraCommands.fitBounds).not.toHaveBeenCalled();
    expect(screen.getByTestId("pin-picker-marker").props.lngLat).toEqual([-46.632, -23.551]);
  });
});

describe("PinPicker: mapa em tela cheia com o pino fixo no centro", () => {
  it("tocar na prévia ou em \"Ajustar no mapa\" abre o mapa grande no ponto atual, com o pino no meio", async () => {
    await setup();
    expect(screen.queryByTestId("pin-picker-full-map")).toBeNull();
    await fireEvent.press(screen.getByLabelText("Ajustar o local no mapa"));
    const full = screen.getByTestId("pin-picker-full-map");
    expect(full.props.dragPan).not.toBe(false);
    expect(initialRegion("pin-picker-full-map").latitude).toBeCloseTo(-23.55);
    expect(initialRegion("pin-picker-full-map").longitude).toBeCloseTo(-46.63);
    expect(screen.getByTestId("pin-picker-center-pin")).toBeOnTheScreen();
    expect(screen.getByText("Mova o mapa até o pino ficar no local certo.")).toBeOnTheScreen();
    // Topo compacto: "Cancelar" é um botão só com ícone (o de texto esticava e empurrava o título).
    expect(screen.queryByText("Cancelar")).toBeNull();
    expect(screen.getByText("Escolha o local")).toBeOnTheScreen();

    await fireEvent.press(screen.getByLabelText("Cancelar"));
    expect(screen.queryByTestId("pin-picker-full-map")).toBeNull();
    await fireEvent.press(screen.getByText("Ajustar no mapa"));
    expect(screen.getByTestId("pin-picker-full-map")).toBeOnTheScreen();
  });

  it("mover o mapa e confirmar escolhe o centro e fecha", async () => {
    const { onChange } = await setup();
    await pickOnMap(-23.5612, -46.6401);
    expect(onChange).toHaveBeenCalledWith({ lat: -23.5612, lng: -46.6401 });
    expect(screen.queryByTestId("pin-picker-full-map")).toBeNull();
  });

  it("cancelar fecha sem mudar o ponto", async () => {
    const { onChange } = await setup();
    await fireEvent.press(screen.getByText("Ajustar no mapa"));
    await fireEvent(
      screen.getByTestId("pin-picker-full-map"),
      "regionDidChange",
      mapEvents.region({ latitude: -23.6, longitude: -46.7, latitudeDelta: 0.005, longitudeDelta: 0.005 }),
    );
    await fireEvent.press(screen.getByLabelText("Cancelar"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("tocar num ponto do mapa grande leva o pino até lá", async () => {
    const { onChange } = await setup();
    await fireEvent.press(screen.getByText("Ajustar no mapa"));
    await fireEvent.press(screen.getByTestId("pin-picker-full-map"), mapEvents.at(-23.57, -46.65));
    const target = boundsToRegion(cameraCommands.fitBounds.mock.calls.at(-1)[0]);
    expect(target.latitude).toBeCloseTo(-23.57);
    expect(target.longitude).toBeCloseTo(-46.65);
    await fireEvent.press(screen.getByText("Confirmar este local"));
    expect(onChange).toHaveBeenCalledWith({ lat: -23.57, lng: -46.65 });
  });

  it("botões de zoom (para quem não usa pinça) aproximam e afastam no mesmo centro", async () => {
    await setup();
    await fireEvent.press(screen.getByText("Ajustar no mapa"));
    await fireEvent.press(screen.getByLabelText("Aproximar"));
    const closer = boundsToRegion(cameraCommands.fitBounds.mock.calls.at(-1)[0]);
    expect(closer.latitude).toBeCloseTo(-23.55);
    expect(closer.latitudeDelta).toBeCloseTo(0.0025);
    await fireEvent.press(screen.getByLabelText("Afastar"));
    await fireEvent.press(screen.getByLabelText("Afastar"));
    const farther = boundsToRegion(cameraCommands.fitBounds.mock.calls.at(-1)[0]);
    expect(farther.longitude).toBeCloseTo(-46.63);
    expect(farther.latitudeDelta).toBeCloseTo(0.01);
  });
});

describe("PinPicker sem ponto ainda (marcar no mapa)", () => {
  it("a prévia abre no centro informado, sem marcador; o mapa grande escolhe o ponto", async () => {
    const { onChange } = await setup(null);
    expect(initialRegion().latitude).toBeCloseTo(-23.55);
    expect(screen.queryByTestId("pin-picker-marker")).toBeNull();
    expect(screen.getByText("Toque em \"Escolher no mapa\" e mova o mapa até a rua onde o pet foi visto.")).toBeOnTheScreen();

    await fireEvent.press(screen.getByText("Escolher no mapa"));
    expect(initialRegion("pin-picker-full-map").longitude).toBeCloseTo(-46.63);
    await fireEvent.press(screen.getByText("Confirmar este local"));
    expect(onChange).toHaveBeenCalledWith({ lat: -23.55, lng: -46.63 });
  });
});
