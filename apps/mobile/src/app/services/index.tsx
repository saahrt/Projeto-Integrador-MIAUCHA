import { useCallback, useRef, useState } from "react";
import { Linking, Platform } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { phoneLink } from "@miaucha/shared";
import { getCurrentLocation } from "@/features/location";
import { createDeviceDirections } from "@/features/occurrences";
import { ServicesScreen, useServicesClient } from "@/features/services";
import { showAlert } from "@/lib/dialog";
import { openAppSettings } from "@/lib/settings";

// Estabelecimento: o destino é o endereço exato (público).
const showDirections = createDeviceDirections({ Linking, Alert: { alert: showAlert }, Platform }, { exact: true });
const open = (url: string) =>
  void Linking.openURL(url).catch(() => showAlert("Não foi possível abrir", "Confira se há um app para isso instalado no celular."));

export default function Services() {
  const client = useServicesClient();
  const [refreshSignal, setRefreshSignal] = useState(0);
  const focusedBefore = useRef(false);

  // Ao voltar da indicação, recarrega para a nova indicação aparecer.
  useFocusEffect(
    useCallback(() => {
      if (focusedBefore.current) setRefreshSignal((n) => n + 1);
      focusedBefore.current = true;
    }, []),
  );

  return (
    <ServicesScreen
      client={client}
      getLocation={getCurrentLocation}
      refreshSignal={refreshSignal}
      onBack={() => router.back()}
      onSuggest={() => router.push("/services/new")}
      onDirections={showDirections}
      onCall={(phone) => open(phoneLink(phone))}
      onOpenWebsite={open}
      onOpenSettings={openAppSettings}
    />
  );
}
