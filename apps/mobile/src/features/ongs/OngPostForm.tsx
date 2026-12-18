import { useState } from "react";
import { Text, View } from "react-native";
import { MAX_ONG_POST_PHOTOS, ONG_POST_KINDS, ongPostKindLabel, parseBrDateTime, validateOngPost, type LatLng, type OngPostErrors, type OngPostInput, type OngPostKind, type Species } from "@miaucha/shared";
import { PrimaryButton, SectionLabel, TextField } from "@/components";
import { PinPicker } from "@/features/map/PinPicker";
import { PhotoPickerField } from "@/features/pets/PhotoPickerField";
import type { PickedPhoto } from "@/features/pets/photos";
import { SpeciesSelector } from "@/features/pets/SpeciesSelector";
import { ChoiceChips } from "./ChoiceChips";

type Props = {
  start: LatLng;
  onSubmit: (input: OngPostInput, photos: PickedPhoto[]) => void;
  onPickPhotos: (remaining: number) => Promise<PickedPhoto[]>;
  loading?: boolean;
  serverError?: string;
};

/** Nova publicação da organização: adoção, evento ou campanha. */
export function OngPostForm({ start, onSubmit, onPickPhotos, loading, serverError }: Props) {
  const [kind, setKind] = useState<OngPostKind | "">("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [species, setSpecies] = useState<Species>("dog");
  const [date, setDate] = useState("");
  const [time, setTime] = useState("");
  const [link, setLink] = useState("");
  const [photos, setPhotos] = useState<PickedPhoto[]>([]);
  const [point, setPoint] = useState<LatLng>(start);
  const [errors, setErrors] = useState<OngPostErrors>({});

  function submit() {
    const input: OngPostInput = { kind, title: title.trim(), description: description.trim(), lat: point.lat, lng: point.lng };
    if (kind === "adoption") input.species = species;
    if (kind === "event") input.eventAt = parseBrDateTime(date, time)?.toISOString();
    if (kind === "campaign" && link.trim()) input.link = link.trim();
    const found = validateOngPost(input);
    setErrors(found);
    if (Object.keys(found).length === 0) onSubmit(input, photos);
  }

  return (
    <View className="gap-5">
      <View>
        <SectionLabel>Tipo</SectionLabel>
        <ChoiceChips options={ONG_POST_KINDS.map((k) => ({ key: k, label: ongPostKindLabel(k) }))} value={kind} onChange={setKind} />
        {errors.kind ? <Text className="mt-1 font-ui-semibold text-xs text-lost-deep">{errors.kind}</Text> : null}
      </View>
      <TextField label="Título" value={title} onChangeText={setTitle} maxLength={80} error={errors.title} />
      <TextField label="Descrição" value={description} onChangeText={setDescription} multiline maxLength={1000} error={errors.description} />
      {kind === "adoption" ? (
        <View>
          <SectionLabel>Espécie</SectionLabel>
          <SpeciesSelector value={species} onChange={setSpecies} error={errors.species} />
        </View>
      ) : null}
      {kind === "event" ? (
        <View className="flex-row gap-3">
          <View className="flex-1">
            <TextField label="Data (dd/mm/aaaa)" value={date} onChangeText={setDate} keyboardType="numbers-and-punctuation" placeholder="20/12/2026" error={errors.eventAt} />
          </View>
          <View style={{ width: 120 }}>
            <TextField label="Hora (hh:mm)" value={time} onChangeText={setTime} keyboardType="numbers-and-punctuation" placeholder="14:00" />
          </View>
        </View>
      ) : null}
      {kind === "campaign" ? (
        <TextField label="Link (vaquinha, Pix, site)" value={link} onChangeText={setLink} autoCapitalize="none" keyboardType="url" error={errors.link} hint="Opcional. Precisa começar com https://" />
      ) : null}
      <View>
        <SectionLabel>Fotos</SectionLabel>
        <PhotoPickerField photos={photos} onChange={setPhotos} onPickPhotos={onPickPhotos} max={MAX_ONG_POST_PHOTOS} />
      </View>
      <View>
        <SectionLabel>{kind === "event" ? "Local do evento" : "Onde fica"}</SectionLabel>
        <PinPicker value={point} onChange={setPoint} hint="Arraste o marcador ou toque no mapa. Este local aparece para todos." />
        {errors.location ? <Text className="mt-1 font-ui-semibold text-xs text-lost-deep">{errors.location}</Text> : null}
      </View>
      {serverError ? <Text className="text-center font-ui-semibold text-sm text-lost-deep">{serverError}</Text> : null}
      <PrimaryButton title="Publicar" onPress={submit} loading={loading} />
    </View>
  );
}
