import { BadRequestException, Body, Controller, Inject, Post, UseGuards } from "@nestjs/common";
import { ThrottlerGuard } from "@nestjs/throttler";
import { validateAbuseReport } from "@miaucha/shared";
import type { Pool } from "pg";
import { AccessTokenGuard, CurrentUserId } from "../auth/access-token.guard";
import { num, str } from "../auth/body";
import { PG_POOL } from "../tokens";

/** Só registrar: não há rota de leitura, a denúncia nunca fica pública. Com rate limit (NF-04). */
@Controller("abuse-reports")
@UseGuards(AccessTokenGuard, ThrottlerGuard)
export class AbuseController {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  @Post()
  async create(@CurrentUserId() userId: string, @Body() body: unknown): Promise<{ id: string; createdAt: string }> {
    const input = { description: str(body, "description"), lat: num(body, "lat"), lng: num(body, "lng") };
    const errors = validateAbuseReport(input);
    if (Object.keys(errors).length > 0) throw new BadRequestException({ message: "Confira os dados da denúncia", errors });
    const { rows } = await this.pool.query<{ id: string; created_at: Date }>(
      `insert into abuse_reports (reporter_id, description, location)
       values ($1, $2, st_setsrid(st_makepoint($3, $4), 4326)::geography)
       returning id, created_at`,
      [userId, input.description.trim(), input.lng, input.lat],
    );
    return { id: rows[0].id, createdAt: rows[0].created_at.toISOString() };
  }
}
