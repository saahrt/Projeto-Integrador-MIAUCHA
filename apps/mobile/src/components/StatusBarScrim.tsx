import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { colors } from "@miaucha/shared";

/**
 * Faixa fixa na cor da marca atrás da barra de status. Em telas cujo cabeçalho laranja rola junto com o
 * conteúdo (Início, Perfil), sem ela o título passava por cima da hora e da bateria.
 */
export function StatusBarScrim() {
  const insets = useSafeAreaInsets();
  return (
    <View
      testID="status-bar-scrim"
      pointerEvents="none"
      style={{ position: "absolute", top: 0, left: 0, right: 0, height: insets.top, zIndex: 10, backgroundColor: colors.brand }}
    />
  );
}
