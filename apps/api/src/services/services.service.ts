import { BadRequestException, Inject, Injectable, NotFoundException } from "@nestjs/common";
import {
  PET_SERVICES_LIMIT,
  PET_SERVICES_RADIUS_KM,
  decodeGeohash,
  validatePetService,
  type PetService,
  type PetServiceInput,
  type PetServiceKind,
} from "@miaucha/shared";
import type { Pool } from "pg";
import { UUID_RE } from "../storage/photo-uploads";
import { PG_POOL } from "../tokens";

type Row = {
  id: string;
  kind: PetServiceKind;
  name: string;
  lat: number;
  lng: number;
  address: string | null;
  phone: string | null;
  website: string | null;
  opening_hours: string | null;
  source: PetService["source"];
};

const COLUMNS = `id, kind, name, st_y(location::geometry) as lat, st_x(location::geometry) as lng,
  address, phone, website, opening_hours, source`;

const toPublic = (r: Row): PetService => ({
  id: r.id,
  kind: r.kind,
  name: r.name,
  location: { lat: r.lat, lng: r.lng },
  address: r.address,
  phone: r.phone,
  website: r.website,
  openingHours: r.opening_hours,
  source: r.source,
});

const optional = (value: string | undefined) => value?.trim() || null;

@Injectable()
export class ServicesService {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  /** Estabelecimentos até PET_SERVICES_RADIUS_KM do centro da célula, do mais perto ao mais longe. */
  async search(geohash: string, kind?: PetServiceKind): Promise<PetService[]> {
    const { center } = decodeGeohash(geohash);
    const params: unknown[] = [center.lng, center.lat, PET_SERVICES_RADIUS_KM * 1000, PET_SERVICES_LIMIT];
    const kindSql = kind ? `and kind = $${params.push(kind)}` : "";
    const { rows } = await this.pool.query<Row>(
      `with c as (select st_setsrid(st_makepoint($1, $2), 4326)::geography as point)
       select ${COLUMNS} from pet_services, c
        where st_dwithin(location, c.point, $3) ${kindSql}
        order by st_distance(location, c.point), name
        limit $4`,
      params,
    );
    return rows.map(toPublic);
  }

  async suggest(userId: string, input: PetServiceInput): Promise<PetService> {
    const errors = validatePetService(input);
    if (Object.keys(errors).length > 0) throw new BadRequestException({ message: "Confira os dados do estabelecimento", errors });
    const { rows } = await this.pool.query<Row>(
      `insert into pet_services (kind, name, location, address, phone, source, created_by)
       values ($1, $2, st_setsrid(st_makepoint($3, $4), 4326)::geography, $5, $6, 'community', $7)
       returning ${COLUMNS}`,
      [input.kind, input.name.trim(), input.lng, input.lat, optional(input.address), optional(input.phone), userId],
    );
    return toPublic(rows[0]);
  }

  /** Só a própria indicação. Registro do OpenStreetMap não sai por aqui. */
  async remove(userId: string, id: string): Promise<void> {
    const notFound = () => new NotFoundException("Estabelecimento não encontrado");
    if (!UUID_RE.test(id)) throw notFound();
    const { rowCount } = await this.pool.query("delete from pet_services where id = $1 and created_by = $2 and source = 'community'", [id, userId]);
    if (!rowCount) throw notFound();
  }
}
