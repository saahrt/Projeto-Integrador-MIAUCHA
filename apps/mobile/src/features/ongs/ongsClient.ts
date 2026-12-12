import {
  encodeGeohash,
  formatEventDate,
  ongPostKindLabel,
  organizationKindLabel,
  validateOngPost,
  validateOrganization,
  type LatLng,
  type OngPost,
  type OngPostInput,
  type OngPostKind,
  type Organization,
  type OrganizationInput,
  type Species,
} from "@miaucha/shared";
import { ApiError, type ApiSession } from "@/features/auth/apiSession";
import { uploadPhotoVia, type Uploader } from "@/features/pets/petsClient";
import type { PickedPhoto } from "@/features/pets/photos";

export type OngsClient = {
  /** Mural da região de `here` (só o geohash de ~5 km sai do aparelho). */
  feed(here: LatLng, kind?: OngPostKind): Promise<OngPost[]>;
  /** null quando a conta ainda não cadastrou organização. */
  myOrganization(): Promise<Organization | null>;
  saveOrganization(input: OrganizationInput): Promise<Organization>;
  myPosts(): Promise<OngPost[]>;
  createPost(input: OngPostInput): Promise<OngPost>;
  addPhoto(postId: string, photo: PickedPhoto): Promise<{ id: string; url: string }>;
  removePost(id: string): Promise<void>;
  /** Apaga a organização e todas as publicações. A conta continua. */
  removeOrganization(): Promise<void>;
};

const BASE = "/me/organization";

export function createHttpOngsClient({ session, upload }: { session: ApiSession; upload: Uploader }): OngsClient {
  return {
    feed: (here, kind) => session.authed<OngPost[]>("GET", `/ong-posts?geohash=${encodeGeohash(here.lat, here.lng, 5)}${kind ? `&kind=${kind}` : ""}`),
    async myOrganization() {
      try {
        return await session.authed<Organization>("GET", BASE);
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    },
    saveOrganization: (input) => session.authed<Organization>("PUT", BASE, input),
    myPosts: () => session.authed<OngPost[]>("GET", `${BASE}/posts`),
    createPost: (input) => session.authed<OngPost>("POST", `${BASE}/posts`, input),
    addPhoto: (postId, photo) => uploadPhotoVia(session, upload, `${BASE}/posts/${encodeURIComponent(postId)}`, photo),
    removePost: async (id) => void (await session.authed("DELETE", `${BASE}/posts/${encodeURIComponent(id)}`)),
    removeOrganization: async () => void (await session.authed("DELETE", BASE)),
  };
}

/** Publica e envia as fotos uma a uma. Uma foto que falha não desfaz a publicação. */
export async function saveOngPost(client: OngsClient, input: OngPostInput, photos: PickedPhoto[]) {
  const post = await client.createPost(input);
  let failedPhotos = 0;
  for (const photo of photos) {
    try {
      await client.addPhoto(post.id, photo);
    } catch {
      failedPhotos++;
    }
  }
  return { post, failedPhotos };
}

/** Texto para divulgar a publicação no WhatsApp e nas redes. */
export function ongShareText(p: OngPost): string {
  const o = p.organization;
  return [
    `${ongPostKindLabel(p.kind).toUpperCase()}: ${p.title}`,
    `${o.name} (${organizationKindLabel(o.kind)}) · ${o.city}`,
    p.eventAt ? formatEventDate(p.eventAt) : null,
    p.description,
    p.link ? p.link : null,
    o.phone || o.link ? `Contato: ${o.phone ?? o.link}` : null,
    "Veja no app Miaucha.",
  ]
    .filter(Boolean)
    .join("\n");
}

/** Modo demonstração: exemplos marcados e cadastro em memória. */
export function createMockOngsClient(): OngsClient {
  const sampleOrg: Organization = { name: "ONG de exemplo", kind: "ong", city: "Sua cidade", phone: "(24) 0000-0000", link: null };
  let mine: Organization | null = null;
  const posts: OngPost[] = [];
  let n = 0;
  const samples = (here: LatLng): OngPost[] => {
    const at = (north: number) => ({ lat: here.lat + north / 111_195, lng: here.lng });
    const base = { photoUrls: [], organization: sampleOrg, createdAt: new Date().toISOString(), isMine: false, link: null, species: null, eventAt: null };
    return [
      { ...base, id: "ex-adocao", kind: "adoption", title: "Mel para adoção (exemplo)", description: "Cadela dócil, castrada e vacinada.", species: "dog" as Species, location: at(800) },
      { ...base, id: "ex-evento", kind: "event", title: "Feira de adoção (exemplo)", description: "Na praça central, com vacinação gratuita.", eventAt: new Date(Date.now() + 5 * 86_400_000).toISOString(), location: at(-1500) },
      { ...base, id: "ex-campanha", kind: "campaign", title: "Ração para o abrigo (exemplo)", description: "Meta de 200 kg de ração para o mês.", location: at(2500) },
    ];
  };
  const fail = (errors: object) => {
    const first = Object.values(errors)[0];
    if (first) throw new Error(first);
  };
  return {
    async feed(here, kind) {
      return [...posts, ...samples(here)].filter((p) => !kind || p.kind === kind);
    },
    myOrganization: async () => mine,
    async saveOrganization(input) {
      fail(validateOrganization(input));
      mine = { name: input.name.trim(), kind: input.kind as Organization["kind"], city: input.city.trim(), phone: input.phone?.trim() || null, link: input.link?.trim() || null };
      return mine;
    },
    myPosts: async () => posts.filter((p) => p.isMine),
    async createPost(input) {
      fail(validateOngPost(input));
      if (!mine) throw new Error("Cadastre sua organização antes de publicar");
      const post: OngPost = {
        id: `demo-${++n}`,
        kind: input.kind as OngPostKind,
        title: input.title.trim(),
        description: input.description.trim(),
        species: input.kind === "adoption" ? (input.species as Species) : null,
        eventAt: input.kind === "event" ? (input.eventAt ?? null) : null,
        link: input.link?.trim() || null,
        location: { lat: input.lat, lng: input.lng },
        photoUrls: [],
        organization: mine,
        createdAt: new Date().toISOString(),
        isMine: true,
      };
      posts.unshift(post);
      return post;
    },
    async addPhoto(postId, photo) {
      posts.find((p) => p.id === postId)?.photoUrls.push(photo.uri);
      return { id: `${postId}-foto`, url: photo.uri };
    },
    async removePost(id) {
      const i = posts.findIndex((p) => p.id === id);
      if (i >= 0) posts.splice(i, 1);
    },
    async removeOrganization() {
      mine = null;
      posts.splice(0, posts.length);
    },
  };
}
