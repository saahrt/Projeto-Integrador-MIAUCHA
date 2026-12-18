import { useState } from "react";
import { Text, View } from "react-native";
import { PET_SERVICE_KINDS, PET_SERVICE_ADDRESS_MAX, PET_SERVICE_NAME_MAX, colors, petServiceKindLabel, validatePetService, type LatLng, type PetServiceErrors, type PetServiceInput, type PetServiceKind } from "@miaucha/shared";
import { PressableBox, PrimaryButton, SectionLabel, TextField } from "@/components";
import { PinPicker } from "@/features/map/PinPicker";

type Props = {
  /** Onde o mapa começa (a localização de quem indica): é só o ponto inicial do marcador. */
  start: LatLng;
  onSubmit: (input: PetServiceInput) => void;
  loading?: boolean;
  serverError?: string;
};

/** Indicar um estabelecimento ao diretório: tipo, nome, local no mapa e, se quiser, endereço e telefone. */
export function SuggestServiceForm({ start, onSubmit, loading, serverError }: Props) {
  const [kind, setKind] = useState<PetServiceKind | "">("");
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [point, setPoint] = useState<LatLng>(start);
  const [errors, setErrors] = useState<PetServiceErrors>({});

  function submit() {
    const input: PetServiceInput = { kind, name: name.trim(), lat: point.lat, lng: point.lng, address: address.trim(), phone: phone.trim() };
    const found = validatePetService(input);
    setErrors(found);
    if (Object.keys(found).length === 0) onSubmit(input);
  }

  return (
    <View className="gap-5">
      <View>
        <SectionLabel>Tipo</SectionLabel>
        <View className="flex-row flex-wrap gap-2">
          {PET_SERVICE_KINDS.map((k) => {
            const selected = kind === k;
            return (
              <PressableBox
                key={k}
                accessibilityRole="button"
                accessibilityLabel={petServiceKindLabel(k)}
                accessibilityState={{ selected }}
                onPress={() => setKind(k)}
                style={{
                  minHeight: 44,
                  justifyContent: "center",
                  paddingHorizontal: 16,
                  borderRadius: 22,
                  borderWidth: 2,
                  borderColor: selected ? colors.brand : colors.border,
                  backgroundColor: selected ? colors.brandSoft : colors.white,
                }}
              >
                <Text className={selected ? "font-ui-extrabold text-sm text-foreground" : "font-ui-bold text-sm text-muted-foreground"}>{petServiceKindLabel(k)}</Text>
              </PressableBox>
            );
          })}
        </View>
        {errors.kind ? <Text className="mt-1 font-ui-semibold text-xs text-lost-deep">{errors.kind}</Text> : null}
      </View>

      <TextField label="Nome do estabelecimento" value={name} onChangeText={setName} maxLength={PET_SERVICE_NAME_MAX} error={errors.name} />
      <TextField label="Endereço (opcional)" value={address} onChangeText={setAddress} maxLength={PET_SERVICE_ADDRESS_MAX} error={errors.address} />
      <TextField label="Telefone (opcional)" value={phone} onChangeText={setPhone} keyboardType="phone-pad" error={errors.phone} />

      <View>
        <SectionLabel>Local no mapa</SectionLabel>
        <PinPicker value={point} onChange={setPoint} hint="Arraste o marcador ou toque no mapa até a porta do estabelecimento." />
        {errors.location ? <Text className="mt-1 font-ui-semibold text-xs text-lost-deep">{errors.location}</Text> : null}
      </View>

      <Text className="font-sans text-xs leading-4 text-muted-foreground">
        A indicação aparece para todos no diretório, marcada como indicada pela comunidade. Não informe dados pessoais.
      </Text>
      {serverError ? <Text className="text-center font-ui-semibold text-sm text-lost-deep">{serverError}</Text> : null}
      <PrimaryButton title="Enviar indicação" onPress={submit} loading={loading} />
    </View>
  );
}
