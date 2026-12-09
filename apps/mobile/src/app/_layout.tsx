import "../../global.css";
import "@/lib/webStyles";
import { useEffect, useState, type ReactNode } from "react";
import { Stack, router, usePathname } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from "@expo-google-fonts/plus-jakarta-sans";
import { AlertsProvider } from "@/features/alerts";
import { createAlertsRuntimeDeps } from "@/features/alerts/runtime";
import { AuthProvider, DemoBadge, DemoInfoProvider, createClients, redirectTarget, routeFor, useAuth, withDemoGoogle, type AppClients } from "@/features/auth";
import { SessionChatProvider } from "@/features/chat";
import { OccurrencesClientProvider } from "@/features/occurrences";
import { onboardingStore, shouldShowOnboarding } from "@/features/onboarding";
import { PetsClientProvider } from "@/features/pets";
import { statusBarStyleFor } from "@/lib/statusBar";
import { ProfileClientProvider } from "@/features/profile";
import { ServicesClientProvider } from "@/features/services";
import { AbuseClientProvider } from "@/features/abuse";
import { OngsClientProvider } from "@/features/ongs";
import { ApplyUpdates } from "@/features/updates/ApplyUpdates";

SplashScreen.preventAutoHideAsync();

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ PlusJakartaSans_400Regular, PlusJakartaSans_500Medium, PlusJakartaSans_600SemiBold, PlusJakartaSans_700Bold, PlusJakartaSans_800ExtraBold });
  // API real quando EXPO_PUBLIC_API_URL existe (ver apps/mobile/.env.example); senão, clientes falsos em dev.
  // `generation` muda quando o botão do Google (sem credenciais, em dev) entra ou sai da demonstração:
  // o app inteiro remonta com os clientes novos e restaura a sessão deles.
  const [{ clients, generation }, setSession] = useState(() => {
    const swap = (next: AppClients) => setSession((current) => ({ clients: next, generation: current.generation + 1 }));
    return { clients: withDemoGoogle(createClients(), { isDev: __DEV__, swap }), generation: 0 };
  });

  useEffect(() => {
    if (fontsLoaded) SplashScreen.hideAsync();
  }, [fontsLoaded]);

  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <DemoInfoProvider value={{ demo: clients.demo, googleIsDemo: !!clients.googleIsDemo }}>
      <AuthProvider key={generation} client={clients.auth}>
        <PetsClientProvider client={clients.pets}>
          <OccurrencesClientProvider client={clients.occurrences}>
            <ProfileClientProvider client={clients.profile}>
            <ServicesClientProvider client={clients.services}>
            <AbuseClientProvider client={clients.abuse}>
            <OngsClientProvider client={clients.ongs}>
              <AlertsLayer clients={clients}>
                <SessionChatProvider client={clients.chat} realtime={clients.chatRealtime}>
                  <RouteStatusBar />
                  <AuthGate />
                  <DemoBadge />
                  <Stack screenOptions={{ headerShown: false }} />
                </SessionChatProvider>
              </AlertsLayer>
            </OngsClientProvider>
            </AbuseClientProvider>
            </ServicesClientProvider>
            </ProfileClientProvider>
          </OccurrencesClientProvider>
        </PetsClientProvider>
      </AuthProvider>
      </DemoInfoProvider>
      {/* Por último, para o aviso "Atualizando o Miaucha..." ficar por cima de tudo. */}
      <ApplyUpdates />
    </SafeAreaProvider>
  );
}

/** Ícones da barra de status claros sobre foto, escuros sobre telas brancas. */
function RouteStatusBar() {
  return <StatusBar style={statusBarStyleFor(usePathname())} />;
}

/** Mantém o usuário na tela certa para o estado da sessão (login → código → consentimento → app). */
function AuthGate() {
  const { state } = useAuth();
  const pathname = usePathname();
  // Tutorial de boas-vindas: null enquanto lê do aparelho; mostrado uma vez ao chegar no app.
  const [seenOnboarding, setSeenOnboarding] = useState<boolean | null>(null);

  useEffect(() => {
    void onboardingStore.hasSeen().then(setSeenOnboarding);
  }, []);

  useEffect(() => {
    const target = routeFor(state);
    const to = redirectTarget(pathname, target);
    if (to) router.replace(to);
    else if (shouldShowOnboarding(pathname, target, seenOnboarding)) {
      setSeenOnboarding(true);
      router.push("/welcome");
    }
  }, [state, pathname, seenOnboarding]);

  return null;
}

/** Alertas (S5) só com sessão e consentimento: região aproximada, push e toque na notificação (AL-08). */
function AlertsLayer({ clients, children }: { clients: AppClients; children: ReactNode }) {
  const { state } = useAuth();
  const [deps] = useState(() => createAlertsRuntimeDeps(clients.occurrences, clients.alerts));
  return (
    <AlertsProvider
      client={clients.alerts}
      active={state.status === "signedIn" && state.user.hasConsent}
      deps={deps}
      onOpenOccurrence={(id) => router.push({ pathname: "/occurrences/[id]", params: { id } })}
      onOpenConversation={(id) => router.push({ pathname: "/chat/[id]", params: { id } })}
    >
      {children}
    </AlertsProvider>
  );
}
