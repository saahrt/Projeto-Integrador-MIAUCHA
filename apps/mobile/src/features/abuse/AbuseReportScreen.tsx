import { useState } from "react";
import { Text, View } from "react-native";
import { CheckCircle2, Phone, ShieldAlert } from "lucide-react-native";
import { ABUSE_CHANNELS, ABUSE_DESCRIPTION_MAX, colors, elevation, validateAbuseReport, withAlpha, type AbuseReportErrors, type LatLng } from "@miaucha/shared";
import { Card, KeyboardScreen, PrimaryButton, ScreenHeader, SectionLabel, TextField } from "@/components";
import { PinPicker } from "@/features/map/PinPicker";
import { centered, READING_MAX_WIDTH } from "@/lib/layout";
import type { AbuseClient } from "./abuseClient";

type Props = {
  client: AbuseClient;
  /** Onde o mapa começa (a localização de quem denuncia, se houver). */
  start: LatLng;
  onBack: () => void;
  /** Abre o discador com o link tel:. */
  onCall: (tel: string) => void;
};

/** Denúncia de maus-tratos: canais oficiais (ligar) e o registro no Miaucha, que não substitui a denúncia oficial. */
export function AbuseReportScreen({ client, start, onBack, onCall }: Props) {
  const [description, setDescription] = useState("");
  const [point, setPoint] = useState<LatLng>(start);
  const [errors, setErrors] = useState<AbuseReportErrors>({});
  const [busy, setBusy] = useState(false);
  const [serverError, setServerError] = useState<string>();
  const [done, setDone] = useState(false);

  async function submit() {
    const input = { description: description.trim(), lat: point.lat, lng: point.lng };
    const found = validateAbuseReport(input);
    setErrors(found);
    if (Object.keys(found).length > 0) return;
    setBusy(true);
    setServerError(undefined);
    try {
      await client.report(input);
      setDone(true);
    } catch (e) {
      setServerError(e instanceof Error ? e.message : "Não foi possível registrar a denúncia");
    } finally {
      setBusy(false);
    }
  }

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Denunciar maus-tratos" subtitle="Maus-tratos a animais é crime (Lei 9.605/98)" onBack={onBack} />
      <KeyboardScreen className="flex-1" contentContainerStyle={{ ...centered(READING_MAX_WIDTH), padding: 20, paddingBottom: 40, gap: 16 }}>
        <View className="gap-3 rounded-3xl p-4" style={{ backgroundColor: withAlpha(colors.lost, 0.1) }}>
          <View className="flex-row items-center gap-2">
            <ShieldAlert size={20} color={colors.lostDeep} />
            <Text className="flex-1 font-ui-extrabold text-base text-foreground">Está acontecendo agora?</Text>
          </View>
          <Text className="font-sans text-sm text-foreground">Ligue para a Polícia Militar se há um animal em perigo neste momento.</Text>
          <PrimaryButton title="Ligar 190" onPress={() => onCall("tel:190")} icon={<Phone size={16} color={colors.white} />} />
        </View>

        <View className="gap-3">
          <SectionLabel>Canais oficiais</SectionLabel>
          {ABUSE_CHANNELS.slice(1).map((channel) => (
            <View key={channel.title} testID={`channel-${channel.title}`} className="gap-2 rounded-3xl border border-border bg-card p-4" style={elevation.card}>
              <Text className="font-ui-extrabold text-base text-foreground">{channel.title}</Text>
              <Text className="font-sans text-sm text-muted-foreground">{channel.description}</Text>
              {channel.phones.map((p) => (
                <View key={p.tel} className="gap-0.5">
                  {p.detail ? <Text className="font-ui-semibold text-xs text-muted-foreground">{p.detail}</Text> : null}
                  <PrimaryButton title={`Ligar ${p.label}`} size="sm" variant="outline" onPress={() => onCall(p.tel)} icon={<Phone size={14} color={colors.foreground} />} />
                </View>
              ))}
            </View>
          ))}
        </View>

        <Card className="gap-4">
          <SectionLabel>Registrar no Miaucha</SectionLabel>
          {done ? (
            <View className="items-center gap-2 py-2">
              <CheckCircle2 size={32} color={colors.found} />
              <Text className="text-center font-ui-extrabold text-base text-foreground">Denúncia registrada</Text>
              <Text className="text-center font-sans text-sm text-muted-foreground">
                Obrigado. Para que as autoridades possam agir, faça também a denúncia por um dos canais oficiais acima.
              </Text>
            </View>
          ) : (
            <>
              <Text className="font-sans text-sm leading-5 text-muted-foreground">
                O registro fica com a equipe do Miaucha, sem aparecer para outros usuários, e não substitui a denúncia aos canais oficiais.
              </Text>
              <TextField
                label="O que aconteceu"
                value={description}
                onChangeText={setDescription}
                multiline
                maxLength={ABUSE_DESCRIPTION_MAX}
                hint="Descreva o animal, a situação e há quanto tempo acontece. Não precisa se identificar."
                error={errors.description}
              />
              <View>
                <Text className="mb-1.5 font-ui-semibold text-sm text-foreground">Onde</Text>
                <PinPicker value={point} onChange={setPoint} hint="Arraste o marcador ou toque no mapa até o local dos maus-tratos." />
                {errors.location ? <Text className="mt-1 font-ui-semibold text-xs text-lost-deep">{errors.location}</Text> : null}
              </View>
              {serverError ? <Text className="text-center font-ui-semibold text-sm text-lost-deep">{serverError}</Text> : null}
              <PrimaryButton title="Registrar denúncia" onPress={() => void submit()} loading={busy} />
            </>
          )}
        </Card>
      </KeyboardScreen>
    </View>
  );
}
