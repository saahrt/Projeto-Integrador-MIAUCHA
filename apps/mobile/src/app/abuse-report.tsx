import { useEffect, useState } from "react";
import { Linking, Text, View } from "react-native";
import { router } from "expo-router";
import type { LatLng } from "@miaucha/shared";
import { AbuseReportScreen, useAbuseClient } from "@/features/abuse";
import { getCurrentLocation } from "@/features/location";
import { showAlert } from "@/lib/dialog";

/** Sem localização, o mapa começa no centro de Barra Mansa (a pessoa arrasta o marcador até o local). */
const FALLBACK: LatLng = { lat: -22.5446, lng: -44.1714 };

export default function AbuseReport() {
  const client = useAbuseClient();
  const [start, setStart] = useState<LatLng | null>(null);

  useEffect(() => {
    void getCurrentLocation().then((r) => setStart(r.status === "ok" ? r.coords : FALLBACK));
  }, []);

  if (!start) {
    return (
      <View className="flex-1 items-center justify-center bg-background">
        <Text className="font-sans text-sm text-muted-foreground">Carregando...</Text>
      </View>
    );
  }
  return (
    <AbuseReportScreen
      client={client}
      start={start}
      onBack={() => router.back()}
      onCall={(tel) => void Linking.openURL(tel).catch(() => showAlert("Não foi possível ligar", "Disque o número pelo telefone do celular."))}
    />
  );
}
