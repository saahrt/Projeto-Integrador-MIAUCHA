import { Text, View } from "react-native";
import { PET_SEXES, petSexLabel, type PetSex } from "@miaucha/shared";
import { ChoiceChips } from "@/components";

/** Macho, fêmea ou "não sei" (comum para quem avistou ou encontrou o animal). */
export function SexSelector({ value, onChange, error }: { value: PetSex; onChange: (sex: PetSex) => void; error?: string }) {
  return (
    <View>
      <ChoiceChips options={PET_SEXES.map((s) => ({ key: s, label: petSexLabel(s) }))} value={value} onChange={onChange} />
      {error ? <Text className="mt-1 font-ui-semibold text-xs text-lost-deep">{error}</Text> : null}
    </View>
  );
}
