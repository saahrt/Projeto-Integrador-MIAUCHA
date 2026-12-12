import { useCallback, useState } from "react";
import { View } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { HeartHandshake } from "lucide-react-native";
import { colors, type OngPost, type Organization, type OrganizationInput } from "@miaucha/shared";
import { EmptyState, ScreenHeader, SkeletonList } from "@/components";
import { MyOrganizationScreen, useOngsClient } from "@/features/ongs";
import { showAlert } from "@/lib/dialog";

type State = { status: "loading" } | { status: "error"; message: string } | { status: "ready"; organization: Organization | null; posts: OngPost[] };

export default function MyOrganization() {
  const client = useOngsClient();
  const [state, setState] = useState<State>({ status: "loading" });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string>();

  const load = useCallback(async () => {
    try {
      const organization = await client.myOrganization();
      const posts = organization ? await client.myPosts() : [];
      setState({ status: "ready", organization, posts });
    } catch (e) {
      setState({ status: "error", message: e instanceof Error ? e.message : "Não foi possível carregar" });
    }
  }, [client]);

  // Recarrega ao voltar da nova publicação.
  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  async function save(input: OrganizationInput) {
    setSaving(true);
    setError(undefined);
    try {
      const organization = await client.saveOrganization(input);
      setState((s) => (s.status === "ready" ? { ...s, organization } : { status: "ready", organization, posts: [] }));
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar");
      return false;
    } finally {
      setSaving(false);
    }
  }

  function confirmDelete(id: string) {
    showAlert("Apagar publicação?", "Ela some do mural e as fotos são excluídas.", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Apagar",
        style: "destructive",
        onPress: async () => {
          try {
            await client.removePost(id);
            setState((s) => (s.status === "ready" ? { ...s, posts: s.posts.filter((p) => p.id !== id) } : s));
          } catch (e) {
            showAlert("Não foi possível apagar", e instanceof Error ? e.message : "Tente de novo.");
          }
        },
      },
    ]);
  }

  function confirmDeleteOrganization() {
    showAlert("Apagar organização?", "O perfil da organização e todas as publicações somem do mural, com as fotos. Sua conta continua.", [
      { text: "Cancelar", style: "cancel" },
      {
        text: "Apagar",
        style: "destructive",
        onPress: async () => {
          try {
            await client.removeOrganization();
            setState({ status: "ready", organization: null, posts: [] });
          } catch (e) {
            showAlert("Não foi possível apagar", e instanceof Error ? e.message : "Tente de novo.");
          }
        },
      },
    ]);
  }

  if (state.status !== "ready") {
    return (
      <View className="flex-1 bg-background">
        <ScreenHeader title="Minha organização" onBack={() => router.back()} />
        <View className="p-5">
          {state.status === "loading" ? (
            <SkeletonList count={2} />
          ) : (
            <EmptyState icon={<HeartHandshake size={28} color={colors.brand} />} title="Não deu para carregar" message={state.message} actionLabel="Tentar de novo" onAction={() => void load()} />
          )}
        </View>
      </View>
    );
  }

  return (
    <MyOrganizationScreen
      organization={state.organization}
      posts={state.posts}
      saving={saving}
      error={error}
      onSave={save}
      onNewPost={() => router.push("/ongs/new-post")}
      onDeletePost={confirmDelete}
      onDeleteOrganization={confirmDeleteOrganization}
      onBack={() => router.back()}
    />
  );
}
