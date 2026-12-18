import type { LatLng } from "@miaucha/shared";

export type AlertButton = { text: string; style?: "cancel"; onPress?: () => void };

type Deps = {
  platform: string;
  alert: (title: string, message: string, buttons: AlertButton[]) => void;
  openURL: (url: string) => Promise<unknown>;
};

/**
 * MP-06: links universais de rota. Abrem o app instalado ou, sem ele, o navegador.
 * O destino é sempre o ponto PÚBLICO (MP-07): o app nem conhece o ponto exato.
 */
export function directionsOptions({ lat, lng }: LatLng, platform: string) {
  const at = `${lat},${lng}`;
  const options = [
    { label: "Google Maps", url: `https://www.google.com/maps/dir/?api=1&destination=${at}` },
    { label: "Waze", url: `https://waze.com/ul?ll=${at}&navigate=yes` },
  ];
  return platform === "ios" ? [{ label: "Apple Maps", url: `https://maps.apple.com/?daddr=${at}` }, ...options] : options;
}

/** `exact`: destino é o endereço de um estabelecimento (público), não a região aproximada de uma ocorrência. */
export function openDirections(point: LatLng, { platform, alert, openURL }: Deps, { exact = false }: { exact?: boolean } = {}) {
  const buttons: AlertButton[] = directionsOptions(point, platform).map(({ label, url }) => ({
    text: label,
    onPress: () =>
      void openURL(url).catch(() =>
        alert("Não foi possível abrir o mapa", "Confira se há um app de mapas ou um navegador instalado.", [{ text: "OK" }]),
      ),
  }));
  const message = exact ? "Escolha o app de mapas para chegar ao endereço." : "O destino é a região aproximada do registro, não o ponto exato.";
  alert("Como chegar", message, [
    ...buttons,
    { text: "Cancelar", style: "cancel" },
  ]);
}

type DeviceApis = {
  Linking: { openURL(url: string): Promise<unknown> };
  Alert: { alert(title: string, message?: string, buttons?: AlertButton[]): void };
  Platform: { OS: string };
};

/**
 * "Como chegar" com as APIs do aparelho. Chama `Linking.openURL` pelo próprio objeto: passar o método
 * solto (`openURL: Linking.openURL`) perde o `this` e quebra com "_validateURL of undefined".
 */
export function createDeviceDirections({ Linking, Alert, Platform }: DeviceApis, options: { exact?: boolean } = {}) {
  return (point: LatLng) =>
    openDirections(point, {
      platform: Platform.OS,
      alert: (title, message, buttons) => Alert.alert(title, message, buttons),
      openURL: (url) => Linking.openURL(url),
    }, options);
}
