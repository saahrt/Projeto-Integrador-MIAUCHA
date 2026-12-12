import { useState } from "react";
import { Text, View } from "react-native";
import { HeartHandshake, Plus, Trash2 } from "lucide-react-native";
import { ORGANIZATION_KINDS, colors, elevation, ongPostKindLabel, organizationKindLabel, validateOrganization, type OngPost, type Organization, type OrganizationErrors, type OrganizationInput, type OrganizationKind } from "@miaucha/shared";
import { KeyboardScreen, PrimaryButton, ScreenHeader, SectionLabel, TextField } from "@/components";
import { centered, READING_MAX_WIDTH } from "@/lib/layout";
import { ChoiceChips } from "./ChoiceChips";

type Props = {
  organization: Organization | null;
  posts: OngPost[];
  /** Resolve true se salvou; false mantém o formulário aberto (o erro vem por `error`). */
  onSave: (input: OrganizationInput) => Promise<boolean>;
  onNewPost: () => void;
  onDeletePost: (id: string) => void;
  /** Pede confirmação e apaga a organização com as publicações. */
  onDeleteOrganization: () => void;
  onBack: () => void;
  saving?: boolean;
  error?: string;
};

/** Perfil da organização (público) e as publicações dela. */
export function MyOrganizationScreen({ organization, posts, onSave, onNewPost, onDeletePost, onDeleteOrganization, onBack, saving, error }: Props) {
  const [editing, setEditing] = useState(!organization);
  const show = editing || !organization;
  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title="Minha organização" subtitle="ONG, abrigo ou protetor independente" onBack={onBack} />
      <KeyboardScreen className="flex-1" contentContainerStyle={{ ...centered(READING_MAX_WIDTH), padding: 20, paddingBottom: 40, gap: 16 }}>
        {show ? (
          <OrganizationForm
            initial={organization}
            saving={saving}
            error={error}
            onSubmit={async (input) => {
              if (await onSave(input)) setEditing(false);
            }}
          />
        ) : (
          <View className="gap-2 rounded-3xl border border-border bg-card p-4" style={elevation.card}>
            <View className="flex-row items-center gap-3">
              <View className="h-11 w-11 items-center justify-center rounded-2xl bg-brand-soft">
                <HeartHandshake size={22} color={colors.brand} />
              </View>
              <View className="flex-1">
                <Text className="font-ui-extrabold text-base text-foreground">{organization!.name}</Text>
                <Text className="font-sans text-sm text-muted-foreground">{`${organizationKindLabel(organization!.kind)} · ${organization!.city}`}</Text>
              </View>
            </View>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
              <View style={{ flexGrow: 1, flexBasis: 120 }}>
                <PrimaryButton title="Editar dados" size="sm" variant="outline" onPress={() => setEditing(true)} />
              </View>
              <View style={{ flexGrow: 1, flexBasis: 120 }}>
                <PrimaryButton title="Apagar organização" size="sm" variant="outline" icon={<Trash2 size={14} color={colors.lostDeep} />} onPress={onDeleteOrganization} />
              </View>
            </View>
          </View>
        )}

        {organization ? (
          <View className="gap-3">
            <PrimaryButton title="Nova publicação" onPress={onNewPost} icon={<Plus size={16} color={colors.white} />} />
            <SectionLabel>Minhas publicações</SectionLabel>
            {posts.length === 0 ? <Text className="font-sans text-sm text-muted-foreground">Nenhuma publicação ainda.</Text> : null}
            {posts.map((p) => (
              <View key={p.id} testID={`my-post-${p.id}`} className="flex-row items-center gap-3 rounded-2xl border border-border bg-card p-3">
                <View className="flex-1">
                  <Text className="font-ui-bold text-xs text-brand-deep">{ongPostKindLabel(p.kind)}</Text>
                  <Text className="font-ui-bold text-sm text-foreground">{p.title}</Text>
                </View>
                <PrimaryButton title="Apagar" size="sm" variant="outline" icon={<Trash2 size={14} color={colors.lostDeep} />} onPress={() => onDeletePost(p.id)} />
              </View>
            ))}
          </View>
        ) : null}
      </KeyboardScreen>
    </View>
  );
}

function OrganizationForm({ initial, onSubmit, saving, error }: { initial: Organization | null; onSubmit: (input: OrganizationInput) => Promise<void>; saving?: boolean; error?: string }) {
  const [name, setName] = useState(initial?.name ?? "");
  const [kind, setKind] = useState<OrganizationKind | "">(initial?.kind ?? "");
  const [city, setCity] = useState(initial?.city ?? "");
  const [phone, setPhone] = useState(initial?.phone ?? "");
  const [link, setLink] = useState(initial?.link ?? "");
  const [errors, setErrors] = useState<OrganizationErrors>({});

  function submit() {
    const input = { name: name.trim(), kind, city: city.trim(), phone: phone.trim(), link: link.trim() };
    const found = validateOrganization(input);
    setErrors(found);
    if (Object.keys(found).length === 0) void onSubmit(input);
  }

  return (
    <View className="gap-4">
      <Text className="rounded-2xl bg-brand-soft p-3 font-sans text-sm leading-5 text-foreground">
        O nome, a cidade e o contato aparecem para todos no mural. Use um contato da organização, não um pessoal.
      </Text>
      <TextField label="Nome da organização" value={name} onChangeText={setName} maxLength={80} error={errors.name} />
      <View>
        <SectionLabel>Tipo</SectionLabel>
        <ChoiceChips options={ORGANIZATION_KINDS.map((k) => ({ key: k, label: organizationKindLabel(k) }))} value={kind} onChange={setKind} />
        {errors.kind ? <Text className="mt-1 font-ui-semibold text-xs text-lost-deep">{errors.kind}</Text> : null}
      </View>
      <TextField label="Cidade" value={city} onChangeText={setCity} error={errors.city} />
      <TextField label="Telefone ou WhatsApp" value={phone} onChangeText={setPhone} keyboardType="phone-pad" error={errors.phone} />
      <TextField label="Link (Instagram, site)" value={link} onChangeText={setLink} autoCapitalize="none" keyboardType="url" error={errors.link ?? errors.contact} />
      {error ? <Text className="text-center font-ui-semibold text-sm text-lost-deep">{error}</Text> : null}
      <PrimaryButton title="Salvar organização" onPress={submit} loading={saving} />
    </View>
  );
}
