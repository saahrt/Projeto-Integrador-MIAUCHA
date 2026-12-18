import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { router } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { LatLng, OngPostInput } from "@miaucha/shared";
import { KeyboardScreen, ScreenHeader } from "@/components";
import { getCurrentLocation } from "@/features/location";
import { OngPostForm, saveOngPost, useOngsClient } from "@/features/ongs";
import { createPhotoPicker, type PickedPhoto } from "@/features/pets";
import { showAlert } from "@/lib/dialog";
import { centered, READING_MAX_WIDTH } from "@/lib/layout";

const pickPhotos = createPhotoPicker();
/** Sem localização, o mapa começa no centro de Barra Mansa (a pessoa arrasta o marcador até o lugar). */
const FALLBACK: LatLng = { lat: -22.5446, lng: -44.1714 };

export default function NewOngPost() {
  const client = useOngsClient();
  const insets = useSafeAreaInsets();
  const [start, setStart] = useState<LatLng | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    void getCurrentLocation().then((r) => setStart(r.status === "ok" ? r.coords : FALLBACK));
  }, []);

  async function submit(input: OngPostInput, photos: PickedPhoto[]) {
    setBusy(true);
    setError(undefined);
    try {
      const { failedPhotos } = await saveOngPost(client, input, photos);
      if (failedPhotos > 0) {
        showAlert("Publicado", `${failedPhotos === 1 ? "Uma foto não foi enviada" : `${failedPhotos} fotos não foram enviadas`}. Apague e publique de novo se quiser as fotos.`);
      }
      router.back();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível publicar");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Nova publicação" subtitle="Adoção, evento ou campanha" onBack={() => router.back()} />
      <KeyboardScreen className="flex-1" contentContainerStyle={{ ...centered(READING_MAX_WIDTH), padding: 20, paddingBottom: insets.bottom + 24 }}>
        {start ? (
          <OngPostForm start={start} onSubmit={(input, photos) => void submit(input, photos)} onPickPhotos={pickPhotos} loading={busy} serverError={error} />
        ) : (
          <Text className="text-center font-sans text-sm text-muted-foreground">Carregando o mapa...</Text>
        )}
      </KeyboardScreen>
    </View>
  );
}
