import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, StyleSheet, Text, View } from "react-native";
import * as Updates from "expo-updates";
import { colors } from "@miaucha/shared";
import { AppLogo } from "@/components";

type Props = {
  /** Só em build com EAS Update ligado (no dev client e no Jest fica desligado). */
  enabled?: boolean;
  /** Estado do expo-updates (o teste passa um falso). */
  useUpdatesState?: () => { isUpdatePending: boolean };
  /** Reinicia o app já com a atualização baixada. */
  reload?: () => Promise<void>;
};

/**
 * O APK traz o JavaScript da época do build, e o expo-updates baixa a atualização em segundo plano para
 * aplicar só na próxima abertura: um APK antigo abria primeiro no código antigo. Aqui, assim que a
 * atualização termina de baixar (segundos depois de abrir), o app avisa e reinicia uma vez com ela.
 */
export function ApplyUpdates({
  enabled = Updates.isEnabled && !__DEV__,
  useUpdatesState = Updates.useUpdates,
  reload = () => Updates.reloadAsync(),
}: Props) {
  const { isUpdatePending } = useUpdatesState();
  const started = useRef(false);
  const [applying, setApplying] = useState(false);

  useEffect(() => {
    if (!enabled || !isUpdatePending || started.current) return;
    started.current = true;
    setApplying(true);
    // Se não der para reiniciar, o app segue como está e a atualização entra na próxima abertura.
    reload().catch(() => setApplying(false));
  }, [enabled, isUpdatePending, reload]);

  if (!applying) return null;
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[StyleSheet.absoluteFill, { zIndex: 1000, alignItems: "center", justifyContent: "center", gap: 16, backgroundColor: colors.brand }]}
    >
      <View className="h-20 w-20 items-center justify-center rounded-3xl bg-white">
        <AppLogo size={56} />
      </View>
      <Text className="font-ui-bold text-base" style={{ color: colors.white }}>
        Atualizando o Miaucha...
      </Text>
      <ActivityIndicator color={colors.white} />
    </View>
  );
}
