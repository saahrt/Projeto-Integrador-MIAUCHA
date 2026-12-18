import { useCallback, useRef, useState } from "react";
import { Linking, Platform, Share } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { getCurrentLocation } from "@/features/location";
import { createDeviceDirections } from "@/features/occurrences";
import { OngsScreen, ongShareText, useOngsClient } from "@/features/ongs";
import { showAlert } from "@/lib/dialog";
import { openAppSettings } from "@/lib/settings";

// O local da publicação foi escolhido pela própria organização para ser público (feira, abrigo).
const showDirections = createDeviceDirections({ Linking, Alert: { alert: showAlert }, Platform }, { exact: true });
const open = (url: string) =>
  void Linking.openURL(url).catch(() => showAlert("Não foi possível abrir", "Confira se há um app para isso instalado no celular."));

export default function Ongs() {
  const client = useOngsClient();
  const [refreshSignal, setRefreshSignal] = useState(0);
  const focusedBefore = useRef(false);

  // Ao voltar de "Minha organização", recarrega para as publicações novas aparecerem.
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) setRefreshSignal((n) => n + 1);
      focusedBefore.current = true;
    }, []),
  );

  return (
    <OngsScreen
      client={client}
      getLocation={getCurrentLocation}
      refreshSignal={refreshSignal}
      onBack={() => router.back()}
      onOpenMyOrganization={() => router.push("/ongs/organization")}
      onContact={open}
      onDirections={showDirections}
      onShare={(post) => void Share.share({ message: ongShareText(post) }).catch(() => showAlert("Não foi possível compartilhar", "Tente de novo."))}
      onOpenSettings={openAppSettings}
    />
  );
}
