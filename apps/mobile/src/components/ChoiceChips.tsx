import { Text, View } from "react-native";
import { colors } from "@miaucha/shared";
import { PressableBox } from "./PressableBox";

/** Escolha única em pílulas, sobre fundo branco (formulários). */
export function ChoiceChips<K extends string>({ options, value, onChange }: { options: { key: K; label: string }[]; value: K | ""; onChange: (key: K) => void }) {
  return (
    <View className="flex-row flex-wrap gap-2">
      {options.map((o) => {
        const selected = value === o.key;
        return (
          <PressableBox
            key={o.key}
            accessibilityRole="button"
            accessibilityLabel={o.label}
            accessibilityState={{ selected }}
            onPress={() => onChange(o.key)}
            style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 16, borderRadius: 22, borderWidth: 2, borderColor: selected ? colors.brand : colors.border, backgroundColor: selected ? colors.brandSoft : colors.white }}
          >
            <Text className={selected ? "font-ui-extrabold text-sm text-foreground" : "font-ui-bold text-sm text-muted-foreground"}>{o.label}</Text>
          </PressableBox>
        );
      })}
    </View>
  );
}
