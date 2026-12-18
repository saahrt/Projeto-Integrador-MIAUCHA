import { fireEvent, screen } from "@testing-library/react-native";
import { mapEvents } from "./maplibreMock";

/**
 * Escolhe um ponto no PinPicker como o usuário faz: abre o mapa em tela cheia, move o mapa até o
 * ponto ficar sob o pino do centro e confirma.
 */
export async function pickOnMap(lat: number, lng: number) {
  await fireEvent.press(screen.getByLabelText("Ajustar o local no mapa"));
  await fireEvent(
    screen.getByTestId("pin-picker-full-map"),
    "regionDidChange",
    mapEvents.region({ latitude: lat, longitude: lng, latitudeDelta: 0.005, longitudeDelta: 0.005 }),
  );
  await fireEvent.press(screen.getByText("Confirmar este local"));
}
