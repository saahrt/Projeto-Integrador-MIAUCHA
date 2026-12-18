import { Text, View } from "react-native";
import { Image } from "expo-image";
import { Clock, MapPin, Navigation, X } from "lucide-react-native";
import { colors, elevation, speciesLabel, formatTimeAgo, type LatLng, type PublicOccurrence } from "@miaucha/shared";
import { MISSING_REGION, PressableBox, PrimaryButton, SpeciesIcon, StatusBadge } from "@/components";
import { occurrenceTitle } from "@/features/occurrences/OccurrenceDetails";

type Props = {
  occurrence: PublicOccurrence;
  onOpen: (id: string) => void;
  /** MP-06: recebe o ponto público (o app não conhece o exato). */
  onDirections: (point: LatLng) => void;
  onClose: () => void;
  now?: Date;
};

/** Botão de ação do card: divide a linha com o outro e quebra para baixo quando não cabe. */
const ACTION = { flexGrow: 1, flexBasis: 140 } as const;

/** MP-04: card ao tocar num marcador, com foto, nome, espécie e tempo desde o registro. */
export function OccurrenceCard({ occurrence: o, onOpen, onDirections, onClose, now = new Date() }: Props) {
  const title = occurrenceTitle(o);
  const subtitle = [speciesLabel(o.species), o.breed].filter(Boolean).join(" · ");
  return (
    <View className="gap-3 rounded-3xl bg-white p-4" style={elevation.floating}>
      <View className="flex-row gap-3">
        <View className="h-20 w-20 overflow-hidden rounded-2xl bg-muted">
          {o.photoUrls[0] ? (
            <Image accessibilityLabel={`Foto de ${title}`} source={{ uri: o.photoUrls[0] }} contentFit="cover" style={{ width: "100%", height: "100%" }} />
          ) : (
            <View accessibilityLabel={`${title} ainda não tem foto`} className="flex-1 items-center justify-center">
              <SpeciesIcon species={o.species} size={30} color={colors.mutedForeground} />
            </View>
          )}
        </View>

        <View testID="occurrence-card-info" className="flex-1 gap-1">
          {/* `pr-9`: espaço do botão de fechar. Em tela estreita, o selo desce para baixo do nome. */}
          <View className="flex-row items-center gap-x-2 gap-y-1 pr-9" style={{ flexWrap: "wrap" }}>
            <Text numberOfLines={1} className="flex-shrink font-ui-extrabold text-base text-foreground">
              {title}
            </Text>
            <StatusBadge type={o.type} />
          </View>
          <Text testID="occurrence-card-subtitle" numberOfLines={1} className="font-sans text-xs text-muted-foreground">
            {subtitle}
          </Text>
          <View className="flex-row items-center gap-1">
            <Clock size={13} color={colors.brand} />
            <Text className="font-sans text-xs text-muted-foreground">{formatTimeAgo(new Date(o.createdAt), now)}</Text>
          </View>
          <View className="flex-row items-center gap-1">
            <MapPin size={13} color={colors.brand} />
            <Text testID="occurrence-card-address" numberOfLines={1} className="flex-1 font-sans text-xs text-muted-foreground">
              {o.approxAddress ?? MISSING_REGION}
            </Text>
          </View>
        </View>
      </View>

      {/*
        Botões numa linha própria, com a largura do cartão: ao lado da foto eles ficavam espremidos.
        Cada um cresce para dividir a linha, com no mínimo 140 px; numa tela estreita, descem um sob o outro.
      */}
      <View testID="occurrence-card-actions" style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <View testID="occurrence-card-action-details" style={ACTION}>
          <PrimaryButton title="Ver detalhes" size="sm" onPress={() => onOpen(o.id)} />
        </View>
        <View testID="occurrence-card-action-directions" style={ACTION}>
          <PrimaryButton
            title="Como chegar"
            size="sm"
            variant="outline"
            icon={<Navigation size={14} color={colors.foreground} />}
            onPress={() => onDirections(o.publicLocation)}
          />
        </View>
      </View>

      <PressableBox
        accessibilityRole="button"
        accessibilityLabel="Fechar"
        onPress={onClose}
        hitSlop={8}
        style={({ pressed }) => ({ position: "absolute", right: 10, top: 10, width: 32, height: 32, alignItems: "center", justifyContent: "center", borderRadius: 16, backgroundColor: pressed ? colors.border : colors.muted })}
      >
        <X size={16} color={colors.foreground} />
      </PressableBox>
    </View>
  );
}
