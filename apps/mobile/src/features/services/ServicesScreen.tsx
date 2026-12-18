import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { Clock, Globe, MapPin, Navigation, Phone, Plus, Store } from "lucide-react-native";
import { PET_SERVICE_KINDS, colors, elevation, formatDistance, formatOpeningHours, petServiceKindLabel, type LatLng, type PetServiceKind } from "@miaucha/shared";
import { EmptyState, FilterChips, PrimaryButton, SkeletonList, TabHeader } from "@/components";
import type { GetLocation, LocationResult } from "@/features/location/currentLocation";
import { LocationProblem } from "@/features/location/LocationProblem";
import { centered, READING_MAX_WIDTH } from "@/lib/layout";
import type { NearbyService, ServicesClient } from "./servicesClient";

type Filter = "all" | PetServiceKind;

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Todos" },
  ...PET_SERVICE_KINDS.map((kind) => ({ key: kind as Filter, label: petServiceKindLabel(kind) })),
];

type State =
  | { status: "loading" }
  | { status: "location"; result: Exclude<LocationResult, { status: "ok" }> }
  | { status: "error"; message: string }
  | { status: "ready"; services: NearbyService[] };

type Props = {
  client: ServicesClient;
  getLocation: GetLocation;
  onBack: () => void;
  onSuggest: () => void;
  /** Rota até o endereço do estabelecimento (ponto exato: é um comércio, não uma pessoa). */
  onDirections: (point: LatLng) => void;
  onCall: (phone: string) => void;
  onOpenWebsite: (url: string) => void;
  onOpenSettings: () => void;
  /** Mude o valor para recarregar (ex.: ao voltar da indicação). */
  refreshSignal?: number;
};

/** Diretório de serviços pet: veterinárias, pet shops, abrigos e casas de ração perto de você. */
export function ServicesScreen({ client, getLocation, onBack, onSuggest, onDirections, onCall, onOpenWebsite, onOpenSettings, refreshSignal }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [state, setState] = useState<State>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  // Só a resposta do pedido mais recente vale (trocar de filtro rápido não mostra a lista errada).
  const latest = useRef(0);

  const load = useCallback(
    async (mode: "full" | "refresh") => {
      const id = ++latest.current;
      if (mode === "full") setState({ status: "loading" });
      else setRefreshing(true);
      let next: State;
      try {
        const location = await getLocation();
        next =
          location.status !== "ok"
            ? { status: "location", result: location }
            : { status: "ready", services: await client.nearby(location.coords, filter === "all" ? undefined : filter) };
      } catch (e) {
        next = { status: "error", message: e instanceof Error ? e.message : "Não foi possível carregar os serviços" };
      }
      if (id !== latest.current) return;
      setState(next);
      setRefreshing(false);
    },
    [client, getLocation, filter],
  );

  useEffect(() => {
    void load("full");
  }, [load]);

  const firstSignal = useRef(refreshSignal);
  useEffect(() => {
    if (refreshSignal === firstSignal.current) return;
    void load("refresh");
  }, [refreshSignal, load]);

  return (
    <View className="flex-1 bg-background">
      <TabHeader title="Serviços pet" subtitle="Veterinárias, pet shops, abrigos e rações perto de você" onBack={onBack}>
        <FilterChips options={FILTERS} value={filter} onChange={setFilter} />
      </TabHeader>
      <ScrollView
        contentContainerStyle={{ ...centered(READING_MAX_WIDTH), padding: 20, paddingBottom: 40, gap: 12 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load("refresh")} tintColor={colors.brand} colors={[colors.brand]} />}
      >
        {state.status === "loading" ? (
          <SkeletonList count={3} />
        ) : state.status === "location" ? (
          <LocationProblem result={state.result} purpose="mostrar os serviços perto de você" onRetry={() => void load("full")} onOpenSettings={onOpenSettings} />
        ) : state.status === "error" ? (
          <EmptyState
            icon={<Store size={28} color={colors.brand} />}
            title="Não deu para carregar"
            message={state.message}
            actionLabel="Tentar de novo"
            onAction={() => void load("full")}
          />
        ) : state.services.length === 0 ? (
          <EmptyState
            icon={<Store size={28} color={colors.brand} />}
            title="Nenhum estabelecimento por aqui"
            message="Conhece uma clínica, pet shop, abrigo ou casa de ração na região? Indique para a comunidade."
            actionLabel="Indicar um estabelecimento"
            onAction={onSuggest}
          />
        ) : (
          <>
            {state.services.map((s) => (
              <ServiceCard key={s.id} service={s} onDirections={onDirections} onCall={onCall} onOpenWebsite={onOpenWebsite} />
            ))}
            <PrimaryButton title="Indicar um estabelecimento" variant="soft" onPress={onSuggest} icon={<Plus size={16} color={colors.brandDeep} />} />
          </>
        )}
        <Text className="text-center font-sans text-xs text-muted-foreground">Dados de estabelecimentos: © colaboradores do OpenStreetMap</Text>
      </ScrollView>
    </View>
  );
}

/** Botão de ação do card: divide a linha com os outros e quebra para baixo quando não cabe. */
const ACTION = { flexGrow: 1, flexBasis: 100 } as const;

function ServiceCard({
  service: s,
  onDirections,
  onCall,
  onOpenWebsite,
}: {
  service: NearbyService;
  onDirections: (point: LatLng) => void;
  onCall: (phone: string) => void;
  onOpenWebsite: (url: string) => void;
}) {
  return (
    <View testID={`service-${s.id}`} className="gap-2 rounded-3xl border border-border bg-card p-4" style={elevation.card}>
      <View className="flex-row items-start justify-between gap-2">
        <Text className="flex-1 font-ui-extrabold text-base text-foreground">{s.name}</Text>
        <Text className="font-ui-bold text-sm text-brand-deep">{formatDistance(s.distanceMeters)}</Text>
      </View>
      <View className="flex-row flex-wrap items-center gap-2">
        <View className="rounded-full bg-brand-soft px-2.5 py-1">
          <Text className="font-ui-bold text-xs text-brand-deep">{petServiceKindLabel(s.kind)}</Text>
        </View>
        {s.source === "community" ? (
          <View className="rounded-full bg-muted px-2.5 py-1">
            <Text className="font-ui-semibold text-xs text-muted-foreground">Indicado pela comunidade</Text>
          </View>
        ) : null}
      </View>
      {s.address ? (
        <View className="flex-row items-start gap-1.5">
          <MapPin size={14} color={colors.brand} />
          <Text className="flex-1 font-sans text-sm text-muted-foreground">{s.address}</Text>
        </View>
      ) : null}
      {s.openingHours ? (
        <View className="flex-row items-start gap-1.5">
          <Clock size={14} color={colors.brand} />
          <Text className="flex-1 font-sans text-sm text-muted-foreground">{formatOpeningHours(s.openingHours)}</Text>
        </View>
      ) : null}
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
        <View style={ACTION}>
          <PrimaryButton title="Como chegar" size="sm" variant="outline" icon={<Navigation size={14} color={colors.foreground} />} onPress={() => onDirections(s.location)} />
        </View>
        {s.phone ? (
          <View style={ACTION}>
            <PrimaryButton title="Ligar" size="sm" icon={<Phone size={14} color={colors.white} />} onPress={() => onCall(s.phone!)} />
          </View>
        ) : null}
        {s.website ? (
          <View style={ACTION}>
            <PrimaryButton title="Site" size="sm" variant="outline" icon={<Globe size={14} color={colors.foreground} />} onPress={() => onOpenWebsite(s.website!)} />
          </View>
        ) : null}
      </View>
    </View>
  );
}
