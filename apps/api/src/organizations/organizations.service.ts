import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import {
  MAX_ONG_POST_PHOTOS,
  ONG_POSTS_LIMIT,
  ONG_POSTS_RADIUS_KM,
  decodeGeohash,
  validateOngPost,
  validateOrganization,
  type OngPost,
  type OngPostInput,
  type OngPostKind,
  type Organization,
  type OrganizationInput,
} from "@miaucha/shared";
import type { Pool } from "pg";
import type { PhotoStorage } from "../storage/photo-storage";
import { PhotoUploads, UUID_RE, pendingKey } from "../storage/photo-uploads";
import { PG_POOL, PHOTO_STORAGE } from "../tokens";

type OrgRow = { name: string; kind: Organization["kind"]; city: string; phone: string | null; link: string | null };
type PostRow = OrgRow & {
  id: string;
  org_id: string;
  post_kind: OngPostKind;
  title: string;
  description: string;
  species: OngPost["species"];
  event_at: Date | null;
  post_link: string | null;
  lat: number;
  lng: number;
  created_at: Date;
};

const notFound = () => new NotFoundException("Publicação não encontrada");
const optional = (v: string | undefined) => v?.trim() || null;
const toOrg = (r: OrgRow): Organization => ({ name: r.name, kind: r.kind, city: r.city, phone: r.phone, link: r.link });

const POST_SELECT = `select p.id, p.org_id, p.kind as post_kind, p.title, p.description, p.species, p.event_at, p.link as post_link,
  st_y(p.location::geometry) as lat, st_x(p.location::geometry) as lng, p.created_at,
  o.name, o.kind, o.city, o.phone, o.link
  from ong_posts p join organizations o on o.user_id = p.org_id`;

@Injectable()
export class OrganizationsService {
  private readonly photos: PhotoUploads;

  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    @Inject(PHOTO_STORAGE) private readonly storage: PhotoStorage,
  ) {
    this.photos = new PhotoUploads(pool, storage, {
      photosTable: "ong_post_photos",
      parentTable: "ong_posts",
      parentColumn: "post_id",
      ownerColumn: "org_id",
      keyPrefix: "ong-posts",
      maxPhotos: MAX_ONG_POST_PHOTOS,
      tooManyMessage: `Cada publicação pode ter até ${MAX_ONG_POST_PHOTOS} fotos`,
      notFound,
    });
  }

  async get(userId: string): Promise<Organization> {
    const { rows } = await this.pool.query<OrgRow>("select name, kind, city, phone, link from organizations where user_id = $1", [userId]);
    if (!rows[0]) throw new NotFoundException("Você ainda não cadastrou uma organização");
    return toOrg(rows[0]);
  }

  async save(userId: string, input: OrganizationInput): Promise<Organization> {
    const errors = validateOrganization(input);
    if (Object.keys(errors).length > 0) throw new BadRequestException({ message: "Confira os dados da organização", errors });
    const { rows } = await this.pool.query<OrgRow>(
      `insert into organizations (user_id, name, kind, city, phone, link) values ($1, $2, $3, $4, $5, $6)
       on conflict (user_id) do update set name = excluded.name, kind = excluded.kind, city = excluded.city,
         phone = excluded.phone, link = excluded.link, updated_at = now()
       returning name, kind, city, phone, link`,
      [userId, input.name.trim(), input.kind, input.city.trim(), optional(input.phone), optional(input.link)],
    );
    return toOrg(rows[0]);
  }

  async createPost(userId: string, input: OngPostInput): Promise<OngPost> {
    const errors = validateOngPost(input);
    if (Object.keys(errors).length > 0) throw new BadRequestException({ message: "Confira os dados da publicação", errors });
    const org = await this.pool.query("select 1 from organizations where user_id = $1", [userId]);
    if (!org.rowCount) throw new ForbiddenException("Cadastre sua organização antes de publicar");
    const { rows } = await this.pool.query<{ id: string }>(
      `insert into ong_posts (org_id, kind, title, description, species, event_at, link, location)
       values ($1, $2, $3, $4, $5, $6, $7, st_setsrid(st_makepoint($8, $9), 4326)::geography) returning id`,
      [
        userId,
        input.kind,
        input.title.trim(),
        input.description.trim(),
        input.kind === "adoption" ? input.species : null,
        input.kind === "event" ? input.eventAt : null,
        optional(input.link),
        input.lng,
        input.lat,
      ],
    );
    const created = await this.pool.query<PostRow>(`${POST_SELECT} where p.id = $1`, [rows[0].id]);
    return (await this.toPublic(userId, created.rows))[0];
  }

  /** Mural: publicações num raio da célula (~5 km) que o app manda; eventos que já passaram saem. */
  async feed(viewerId: string, geohash: string, kind?: OngPostKind): Promise<OngPost[]> {
    const { center } = decodeGeohash(geohash);
    const params: unknown[] = [center.lng, center.lat, ONG_POSTS_RADIUS_KM * 1000, ONG_POSTS_LIMIT];
    const kindSql = kind ? `and p.kind = $${params.push(kind)}` : "";
    const { rows } = await this.pool.query<PostRow>(
      `${POST_SELECT}
        where st_dwithin(p.location, st_setsrid(st_makepoint($1, $2), 4326)::geography, $3)
          and (p.event_at is null or p.event_at > now() - interval '1 day') ${kindSql}
        order by p.created_at desc, p.id limit $4`,
      params,
    );
    return this.toPublic(viewerId, rows);
  }

  async listMine(userId: string): Promise<OngPost[]> {
    const { rows } = await this.pool.query<PostRow>(`${POST_SELECT} where p.org_id = $1 order by p.created_at desc, p.id`, [userId]);
    return this.toPublic(userId, rows);
  }

  /** Apaga a organização, as publicações e os arquivos das fotos. A conta continua. */
  async remove(userId: string): Promise<void> {
    const { rows } = await this.pool.query<{ object_key: string; uploaded_at: Date | null }>(
      `select ph.object_key, ph.uploaded_at from ong_post_photos ph join ong_posts p on p.id = ph.post_id where p.org_id = $1`,
      [userId],
    );
    const { rowCount } = await this.pool.query("delete from organizations where user_id = $1", [userId]);
    if (!rowCount) throw new NotFoundException("Você ainda não cadastrou uma organização");
    await this.deleteFiles(rows);
  }

  /** Apaga a publicação e os arquivos das fotos (inclusive envios nunca confirmados). */
  async removePost(userId: string, id: string): Promise<void> {
    if (!UUID_RE.test(id)) throw notFound();
    const { rows } = await this.pool.query<{ object_key: string; uploaded_at: Date | null }>(
      `select ph.object_key, ph.uploaded_at from ong_post_photos ph join ong_posts p on p.id = ph.post_id where p.id = $1 and p.org_id = $2`,
      [id, userId],
    );
    const { rowCount } = await this.pool.query("delete from ong_posts where id = $1 and org_id = $2", [id, userId]);
    if (!rowCount) throw notFound();
    await this.deleteFiles(rows);
  }

  /** Arquivos das fotos, inclusive envios nunca confirmados. Melhor esforço: o registro já saiu do banco. */
  private async deleteFiles(rows: { object_key: string; uploaded_at: Date | null }[]) {
    const keys = rows.flatMap((r) => (r.uploaded_at ? [r.object_key] : [r.object_key, pendingKey(r.object_key)]));
    await Promise.allSettled(keys.map((key) => this.storage.delete(key)));
  }

  requestUpload(userId: string, postId: string, contentType: string) {
    return this.photos.requestUpload(userId, postId, contentType);
  }

  confirmUpload(userId: string, postId: string, photoId: string) {
    return this.photos.confirmUpload(userId, postId, photoId);
  }

  private async toPublic(viewerId: string, rows: PostRow[]): Promise<OngPost[]> {
    if (rows.length === 0) return [];
    const { rows: photos } = await this.pool.query<{ post_id: string; object_key: string }>(
      `select post_id, object_key from ong_post_photos where post_id = any($1::uuid[]) and uploaded_at is not null order by uploaded_at, id`,
      [rows.map((r) => r.id)],
    );
    return Promise.all(
      rows.map(async (r) => ({
        id: r.id,
        kind: r.post_kind,
        title: r.title,
        description: r.description,
        species: r.species,
        eventAt: r.event_at ? r.event_at.toISOString() : null,
        link: r.post_link,
        location: { lat: r.lat, lng: r.lng },
        photoUrls: await Promise.all(photos.filter((p) => p.post_id === r.id).map((p) => this.photos.signedUrl(p.object_key))),
        organization: toOrg(r),
        createdAt: r.created_at.toISOString(),
        isMine: r.org_id === viewerId,
      })),
    );
  }
}
