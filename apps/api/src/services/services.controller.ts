import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Query, UseGuards } from "@nestjs/common";
import { SkipThrottle, ThrottlerGuard } from "@nestjs/throttler";
import { PET_SERVICES_GEOHASH_PRECISION, isPetServiceKind, isValidGeohash } from "@miaucha/shared";
import { AccessTokenGuard, CurrentUserId } from "../auth/access-token.guard";
import { num, str } from "../auth/body";
import { ServicesService } from "./services.service";

/** Diretório de serviços pet. Leitura sem rate limit; indicação com (NF-04). */
@Controller("services")
@UseGuards(AccessTokenGuard, ThrottlerGuard)
export class ServicesController {
  constructor(private readonly services: ServicesService) {}

  /** Só a região aproximada (geohash de 5 caracteres, ~5 km): a posição exata nunca sai do aparelho. */
  @Get()
  @SkipThrottle()
  search(@Query() query: Record<string, unknown>) {
    const { geohash, kind } = query;
    if (!isValidGeohash(geohash, PET_SERVICES_GEOHASH_PRECISION)) {
      throw new BadRequestException(`Informe a região como geohash de ${PET_SERVICES_GEOHASH_PRECISION} caracteres`);
    }
    if (kind !== undefined && !isPetServiceKind(kind)) throw new BadRequestException("Tipo de estabelecimento inválido");
    return this.services.search(geohash, kind);
  }

  @Post()
  suggest(@CurrentUserId() userId: string, @Body() body: unknown) {
    return this.services.suggest(userId, {
      kind: str(body, "kind"),
      name: str(body, "name"),
      lat: num(body, "lat"),
      lng: num(body, "lng"),
      address: str(body, "address"),
      phone: str(body, "phone"),
    });
  }

  @Delete(":id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUserId() userId: string, @Param("id") id: string): Promise<void> {
    await this.services.remove(userId, id);
  }
}
