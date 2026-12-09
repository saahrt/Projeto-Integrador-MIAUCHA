import { Inject, Injectable, Logger, ServiceUnavailableException, UnauthorizedException } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import { transaction } from "../db/transaction";
import type { PhotoStorage } from "../storage/photo-storage";
import { pendingKey } from "../storage/photo-uploads";
import { PG_POOL, PHOTO_STORAGE } from "../tokens";

const EMAIL_TABLES = ["email_codes", "password_reset_codes", "login_attempts"] as const;

@Injectable()
export class AccountService {
  private readonly logger = new Logger(AccountService.name);

  constructor(
    @Inject(PG_POOL) private readonly pool: Pool,
    @Inject(PHOTO_STORAGE) private readonly storage: PhotoStorage,
  ) {}

  /**
   * NF-01: exclui a conta com pets, ocorrências, conversas, alertas, localização e fotos. Os arquivos saem
   * antes do banco: se o storage falhar, a conta continua e dá para tentar de novo. Na ordem contrária,
   * uma falha deixaria fotos sem dono, que ninguém mais saberia apagar.
   */
  async remove(userId: string): Promise<void> {
    const keys = await this.photoKeys(this.pool, userId);
    if ((await this.deleteFiles(keys)) > 0) {
      throw new ServiceUnavailableException("Não foi possível excluir a conta agora. Tente de novo em instantes.");
    }
    const late = await transaction(this.pool, async (client) => {
      const { rows } = await client.query<{ email: string }>("select lower(email) as email from users where id = $1 for update", [userId]);
      if (!rows[0]) throw new UnauthorizedException();
      // Foto enviada por outro aparelho enquanto os arquivos eram apagados.
      const remaining = (await this.photoKeys(client, userId)).filter((key) => !keys.includes(key));
      // Tabelas por e-mail, sem chave estrangeira para users.
      for (const table of EMAIL_TABLES) await client.query(`delete from ${table} where lower(email) = $1`, [rows[0].email]);
      await client.query("delete from users where id = $1", [userId]);
      return remaining;
    });
    await this.deleteFiles(late);
  }

  /** Chaves de todas as fotos que somem com a conta, inclusive as enviadas e nunca confirmadas. */
  private async photoKeys(db: Pool | PoolClient, userId: string): Promise<string[]> {
    const { rows } = await db.query<{ object_key: string; pending: boolean }>(
      `select ph.object_key, ph.uploaded_at is null as pending from pet_photos ph join pets p on p.id = ph.pet_id where p.owner_id = $1
       union
       select ph.object_key, ph.uploaded_at is null from occurrence_photos ph join occurrences o on o.id = ph.occurrence_id where o.author_id = $1
       union
       select ph.object_key, ph.uploaded_at is null
         from chat_photos ph
         join conversations c on c.id = ph.conversation_id
         join occurrences o on o.id = c.occurrence_id
        where c.author_id = $1 or c.requester_id = $1 or o.author_id = $1
       union
       select ph.object_key, ph.uploaded_at is null from ong_post_photos ph join ong_posts p on p.id = ph.post_id where p.org_id = $1`,
      [userId],
    );
    return rows.flatMap((r) => (r.pending ? [r.object_key, pendingKey(r.object_key)] : [r.object_key]));
  }

  /** Apaga os arquivos e devolve quantos falharam. */
  private async deleteFiles(keys: string[]): Promise<number> {
    const results = await Promise.allSettled(keys.map((key) => this.storage.delete(key)));
    const failed = results.filter((r) => r.status === "rejected").length;
    if (failed > 0) this.logger.error(`Exclusão de conta: ${failed} de ${keys.length} arquivos não foram apagados do storage`);
    return failed;
  }
}
