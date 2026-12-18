import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { LatLng, PetServiceInput } from "@miaucha/shared";
import { KeyboardScreen, ScreenHeader } from "@/components";
import { getCurrentLocation } from "@/features/location";
import { SuggestServiceForm, useServicesClient } from "@/features/services";
import { centered, READING_MAX_WIDTH } from "@/lib/layout";

/** Sem localização, o mapa começa no centro de Barra Mansa (a pessoa arrasta o marcador até o lugar). */
const FALLBACK: LatLng = { lat: -22.5446, lng: -44.1714 };

export default function SuggestService() {
  const client = useServicesClient();
  const insets = useSafeAreaInsets();
  const [start, setStart] = useState<LatLng | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    void getCurrentLocation().then((r) => setStart(r.status === "ok" ? r.coords : FALLBACK));
  }, []);

  async function submit(input: PetServiceInput) {
    setBusy(true);
    setError(undefined);
    try {
      await client.suggest(input);
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível enviar a indicação");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Indicar estabelecimento" subtitle="Clínica, pet shop, abrigo ou casa de ração" onBack={() => router.back()} />
      <KeyboardScreen className="flex-1" contentContainerStyle={{ ...centered(READING_MAX_WIDTH), padding: 20, paddingBottom: insets.bottom + 24 }}>
        {start ? (
          <SuggestServiceForm start={start} onSubmit={(input) => void submit(input)} loading={busy} serverError={error} />
        ) : (
          <Text className="text-center font-sans text-sm text-muted-foreground">Carregando o mapa...</Text>
        )}
      </KeyboardScreen>
    </View>
  );
}
