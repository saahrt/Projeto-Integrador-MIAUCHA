import { useCallback, useEffect, useRef, useState } from "react";
import { RefreshControl, ScrollView, Text, View } from "react-native";
import { Image } from "expo-image";
import { CalendarDays, HeartHandshake, MessageCircle, Navigation, Share2 } from "lucide-react-native";
import { colors, elevation, formatEventDate, ongPostKindLabel, organizationKindLabel, phoneLink, type LatLng, type OngPost, type OngPostKind } from "@miaucha/shared";
import { EmptyState, FilterChips, PrimaryButton, SkeletonList, SpeciesIcon, TabHeader } from "@/components";
import type { GetLocation, LocationResult } from "@/features/location/currentLocation";
import { LocationProblem } from "@/features/location/LocationProblem";
import { centered, READING_MAX_WIDTH } from "@/lib/layout";
import type { OngsClient } from "./ongsClient";

type Filter = "all" | OngPostKind;
const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "Todos" },
  { key: "adoption", label: "Adoção" },
  { key: "event", label: "Eventos" },
  { key: "campaign", label: "Campanhas" },
];

type State =
  | { status: "loading" }
  | { status: "location"; result: Exclude<LocationResult, { status: "ok" }> }
  | { status: "error"; message: string }
  | { status: "ready"; posts: OngPost[] };

type Props = {
  client: OngsClient;
  getLocation: GetLocation;
  onBack: () => void;
  onOpenMyOrganization: () => void;
  /** Abre o link de contato (tel: ou https://). */
  onContact: (url: string) => void;
  onDirections: (point: LatLng) => void;
  onShare: (post: OngPost) => void;
  onOpenSettings: () => void;
  refreshSignal?: number;
};

/** Mural das ONGs: adoções, eventos e campanhas da região. */
export function OngsScreen({ client, getLocation, onBack, onOpenMyOrganization, onContact, onDirections, onShare, onOpenSettings, refreshSignal }: Props) {
  const [filter, setFilter] = useState<Filter>("all");
  const [state, setState] = useState<State>({ status: "loading" });
  const [refreshing, setRefreshing] = useState(false);
  const latest = useRef(0);

  const load = useCallback(
    async (mode: "full" | "refresh") => {
      const id = ++latest.current;
      if (mode === "full") setState({ status: "loading" });
      else setRefreshing(true);
      let next: State;
      try {
        const location = await getLocation();
        next = location.status !== "ok" ? { status: "location", result: location } : { status: "ready", posts: await client.feed(location.coords, filter === "all" ? undefined : filter) };
      } catch (e) {
        next = { status: "error", message: e instanceof Error ? e.message : "Não foi possível carregar o mural" };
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
      <TabHeader title="ONGs e adoção" subtitle="Adoções, eventos e campanhas perto de você" onBack={onBack}>
        <FilterChips options={FILTERS} value={filter} onChange={setFilter} />
      </TabHeader>
      <ScrollView
        contentContainerStyle={{ ...centered(READING_MAX_WIDTH), padding: 20, paddingBottom: 40, gap: 12 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => void load("refresh")} tintColor={colors.brand} colors={[colors.brand]} />}
      >
        {state.status === "loading" ? (
          <SkeletonList count={3} />
        ) : state.status === "location" ? (
          <LocationProblem result={state.result} purpose="mostrar as ONGs perto de você" onRetry={() => void load("full")} onOpenSettings={onOpenSettings} />
        ) : state.status === "error" ? (
          <EmptyState icon={<HeartHandshake size={28} color={colors.brand} />} title="Não deu para carregar" message={state.message} actionLabel="Tentar de novo" onAction={() => void load("full")} />
        ) : state.posts.length === 0 ? (
          <EmptyState
            icon={<HeartHandshake size={28} color={colors.brand} />}
            title="Nada por aqui ainda"
            message="Quando ONGs e abrigos da região publicarem adoções, eventos ou campanhas, eles aparecem aqui."
            actionLabel="Sou uma ONG ou abrigo"
            onAction={onOpenMyOrganization}
          />
        ) : (
          <>
            {state.posts.map((p) => (
              <OngPostCard key={p.id} post={p} onContact={onContact} onDirections={onDirections} onShare={onShare} />
            ))}
            <PrimaryButton title="Minha organização" variant="soft" onPress={onOpenMyOrganization} icon={<HeartHandshake size={16} color={colors.brandDeep} />} />
          </>
        )}
      </ScrollView>
    </View>
  );
}

const ACTION = { flexGrow: 1, flexBasis: 100 } as const;

export function OngPostCard({ post: p, onContact, onDirections, onShare }: { post: OngPost; onContact: (url: string) => void; onDirections: (point: LatLng) => void; onShare: (post: OngPost) => void }) {
  const o = p.organization;
  const contact = o.phone ? phoneLink(o.phone) : o.link;
  return (
    <View testID={`ong-post-${p.id}`} className="gap-2 overflow-hidden rounded-3xl border border-border bg-card" style={elevation.card}>
      {p.photoUrls[0] ? (
        <Image accessibilityLabel={`Foto de ${p.title}`} source={{ uri: p.photoUrls[0] }} contentFit="cover" style={{ width: "100%", height: 180 }} />
      ) : p.kind === "adoption" && p.species ? (
        <View className="h-24 items-center justify-center bg-brand-soft">
          <SpeciesIcon species={p.species} size={40} color={colors.brand} />
        </View>
      ) : null}
      <View className="gap-2 px-4 pb-4" style={{ paddingTop: p.photoUrls[0] || p.species ? 4 : 16 }}>
        <View className="self-start rounded-full bg-brand-soft px-2.5 py-1">
          <Text className="font-ui-bold text-xs text-brand-deep">{ongPostKindLabel(p.kind)}</Text>
        </View>
        <Text className="font-ui-extrabold text-base text-foreground">{p.title}</Text>
        <Text className="font-ui-semibold text-sm text-muted-foreground">{`${o.name} · ${organizationKindLabel(o.kind)}`}</Text>
        {p.eventAt ? (
          <View className="flex-row items-center gap-1.5">
            <CalendarDays size={14} color={colors.brand} />
            <Text className="font-ui-bold text-sm text-foreground">{formatEventDate(p.eventAt)}</Text>
          </View>
        ) : null}
        <Text numberOfLines={4} className="font-sans text-sm leading-5 text-foreground">
          {p.description}
        </Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 4 }}>
          {contact ? (
            <View style={ACTION}>
              <PrimaryButton title="Contato" size="sm" icon={<MessageCircle size={14} color={colors.white} />} onPress={() => onContact(contact)} />
            </View>
          ) : null}
          <View style={ACTION}>
            <PrimaryButton title="Como chegar" size="sm" variant="outline" icon={<Navigation size={14} color={colors.foreground} />} onPress={() => onDirections(p.location)} />
          </View>
          <View style={ACTION}>
            <PrimaryButton title="Compartilhar" size="sm" variant="outline" icon={<Share2 size={14} color={colors.foreground} />} onPress={() => onShare(p)} />
          </View>
        </View>
      </View>
    </View>
  );
}
