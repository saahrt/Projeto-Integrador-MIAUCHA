import { useEffect, useRef, useState } from "react";
import { Modal, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Map as MapIcon, MapPin, Minus, Plus, X } from "lucide-react-native";
import { colors, elevation, type LatLng } from "@miaucha/shared";
import { IconButton } from "@/components/IconButton";
import { PressableBox } from "@/components/PressableBox";
import { PrimaryButton } from "@/components/PrimaryButton";
import { MapCanvas, MapPoint, type MapCanvasRef } from "./MapCanvas";
import { regionAround, type Region } from "./region";

/** Zoom de rua (~500 m de altura): dá para acertar o quarteirão. */
const PIN_DELTA = 0.005;
const MAP_HEIGHT = 192;
const PIN_SIZE = 44;
/** Limites dos botões de zoom: de ~50 m (casa) a ~20 km (cidade). */
const MIN_DELTA = 0.0005;
const MAX_DELTA = 0.2;

/** 6 casas (~10 cm): o centro do mapa vem de uma conta com os limites e sobra ruído de ponto flutuante. */
const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

type Props = {
  /** null = ainda sem ponto: a prévia abre em `center` e o mapa grande escolhe o primeiro ponto. */
  value: LatLng | null;
  onChange: (point: LatLng) => void;
  center?: LatLng;
  height?: number;
  /** Texto de ajuda no lugar do padrão (que fala de ocorrência). */
  hint?: string;
};

/**
 * Escolha do ponto (ocorrência, publicação de ONG, serviço, denúncia). No formulário fica só uma
 * prévia parada: um mapa que se arrasta dentro de uma tela que rola perde o gesto para a rolagem
 * no Android. O ajuste é num mapa em tela cheia com o pino fixo no centro: o usuário move o mapa
 * (não o pino) e confirma. O ponto escolhido é o real (só a API o vê); no mapa público aparece o
 * ponto deslocado (MP-07).
 */
export function PinPicker({ value, onChange, center, height = MAP_HEIGHT, hint }: Props) {
  const mapRef = useRef<MapCanvasRef>(null);
  // O último ponto escolhido aqui: quando o valor volta igual, não recentraliza (o usuário já está vendo).
  const lastPicked = useRef<LatLng | null>(value);
  const [open, setOpen] = useState(false);
  const start = value ?? center ?? { lat: 0, lng: 0 };

  useEffect(() => {
    if (!value) return;
    const picked = lastPicked.current;
    if (picked && picked.lat === value.lat && picked.lng === value.lng) return;
    lastPicked.current = value;
    mapRef.current?.animateToRegion(regionAround(value, PIN_DELTA), 300);
  }, [value]);

  function confirm(point: LatLng) {
    setOpen(false);
    lastPicked.current = point;
    // A prévia não se mexe sozinha: leva ela até o ponto novo.
    mapRef.current?.animateToRegion(regionAround(point, PIN_DELTA), 300);
    onChange(point);
  }

  return (
    <View className="gap-2">
      <View className="overflow-hidden rounded-2xl border border-border" style={{ height }}>
        <MapCanvas ref={mapRef} testID="pin-picker-map" initialRegion={regionAround(start, PIN_DELTA)} interactive={false}>
          {value ? (
            <MapPoint testID="pin-picker-marker" coordinate={value} anchor="bottom">
              <View accessibilityLabel="Local marcado">
                <MapPin size={36} color={colors.white} fill={colors.brand} />
              </View>
            </MapPoint>
          ) : null}
        </MapCanvas>
        {/* Por cima da prévia: um toque abre o mapa grande; arrastar aqui rola a tela normalmente. */}
        <PressableBox
          accessibilityRole="button"
          accessibilityLabel="Ajustar o local no mapa"
          onPress={() => setOpen(true)}
          style={{ position: "absolute", top: 0, right: 0, bottom: 0, left: 0 }}
        />
      </View>
      <PrimaryButton
        title={value ? "Ajustar no mapa" : "Escolher no mapa"}
        variant="soft"
        size="sm"
        onPress={() => setOpen(true)}
        icon={<MapIcon size={16} color={colors.brandDeep} />}
      />
      <View className="flex-row items-start gap-2">
        <MapPin size={14} color={colors.brand} />
        <Text className="flex-1 font-sans text-xs text-muted-foreground">
          {hint ??
            (value
              ? "Para ajustar o ponto, toque no mapa. Para os outros, o mapa mostra só uma região aproximada (~150 m)."
              : "Toque em \"Escolher no mapa\" e mova o mapa até a rua onde o pet foi visto.")}
        </Text>
      </View>
      {open ? <FullScreenPicker start={start} onCancel={() => setOpen(false)} onConfirm={confirm} /> : null}
    </View>
  );
}

type FullProps = { start: LatLng; onCancel: () => void; onConfirm: (point: LatLng) => void };

/** Mapa em tela cheia: o pino fica parado no meio e o ponto escolhido é o centro do mapa. */
function FullScreenPicker({ start, onCancel, onConfirm }: FullProps) {
  const insets = useSafeAreaInsets();
  const mapRef = useRef<MapCanvasRef>(null);
  const [initialRegion] = useState(() => regionAround(start, PIN_DELTA));
  // Região visível agora (o centro é o ponto sob o pino).
  const region = useRef<Region>(initialRegion);

  function moveTo(next: Region) {
    region.current = next;
    mapRef.current?.animateToRegion(next, 250);
  }

  function zoom(factor: number) {
    const r = region.current;
    const latitudeDelta = Math.min(MAX_DELTA, Math.max(MIN_DELTA, r.latitudeDelta * factor));
    moveTo({ ...r, latitudeDelta, longitudeDelta: latitudeDelta });
  }

  return (
    <Modal visible animationType="slide" onRequestClose={onCancel} statusBarTranslucent>
      <View className="flex-1 bg-background">
        <View
          className="flex-row items-center justify-between border-b border-border bg-card px-4 pb-3"
          style={{ paddingTop: insets.top + 12 }}
        >
          <IconButton label="Cancelar" icon={<X size={20} color={colors.foreground} />} onPress={onCancel} />
          <Text className="flex-1 text-center font-ui-extrabold text-lg tracking-tight text-foreground">Escolha o local</Text>
          {/* Mesmo tamanho do botão da esquerda, para o título ficar no centro. */}
          <View style={{ width: 44 }} />
        </View>

        <View className="flex-1">
          <MapCanvas
            ref={mapRef}
            testID="pin-picker-full-map"
            initialRegion={initialRegion}
            onRegionChangeComplete={(r) => {
              region.current = r;
            }}
            onPress={(point) => moveTo({ ...region.current, latitude: point.lat, longitude: point.lng })}
          />
          {/* O pino não é do mapa: fica parado no centro, com a ponta no ponto escolhido. */}
          <View
            testID="pin-picker-center-pin"
            pointerEvents="none"
            style={{ position: "absolute", left: "50%", top: "50%", marginLeft: -PIN_SIZE / 2, marginTop: -PIN_SIZE }}
          >
            <MapPin size={PIN_SIZE} color={colors.white} fill={colors.brand} />
          </View>
          <View className="absolute right-4 top-4 gap-2">
            <View style={elevation.raised}>
              <IconButton label="Aproximar" tone="white" icon={<Plus size={20} color={colors.foreground} />} onPress={() => zoom(0.5)} />
            </View>
            <View style={elevation.raised}>
              <IconButton label="Afastar" tone="white" icon={<Minus size={20} color={colors.foreground} />} onPress={() => zoom(2)} />
            </View>
          </View>
        </View>

        <View className="gap-3 border-t border-border bg-card px-4 pt-3" style={{ paddingBottom: insets.bottom + 12 }}>
          <Text className="font-sans text-sm text-muted-foreground">Mova o mapa até o pino ficar no local certo.</Text>
          <PrimaryButton
            title="Confirmar este local"
            onPress={() => onConfirm({ lat: round6(region.current.latitude), lng: round6(region.current.longitude) })}
          />
        </View>
      </View>
    </Modal>
  );
}
