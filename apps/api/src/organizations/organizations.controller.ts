import { BadRequestException, Body, Controller, Delete, Get, HttpCode, HttpStatus, Param, Post, Put, Query, UseGuards } from "@nestjs/common";
import { SkipThrottle, ThrottlerGuard } from "@nestjs/throttler";
import { isOngPostKind, isValidGeohash } from "@miaucha/shared";
import { AccessTokenGuard, CurrentUserId } from "../auth/access-token.guard";
import { num, str } from "../auth/body";
import { OrganizationsService } from "./organizations.service";

/** Área de ONGs. Leituras sem rate limit; escritas com (NF-04). */
@Controller()
@UseGuards(AccessTokenGuard, ThrottlerGuard)
export class OrganizationsController {
  constructor(private readonly orgs: OrganizationsService) {}

  @Get("me/organization")
  @SkipThrottle()
  get(@CurrentUserId() userId: string) {
    return this.orgs.get(userId);
  }

  @Put("me/organization")
  save(@CurrentUserId() userId: string, @Body() body: unknown) {
    return this.orgs.save(userId, { name: str(body, "name"), kind: str(body, "kind"), city: str(body, "city"), phone: str(body, "phone"), link: str(body, "link") });
  }

  @Delete("me/organization")
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeOrganization(@CurrentUserId() userId: string): Promise<void> {
    await this.orgs.remove(userId);
  }

  @Get("me/organization/posts")
  @SkipThrottle()
  listMine(@CurrentUserId() userId: string) {
    return this.orgs.listMine(userId);
  }

  @Post("me/organization/posts")
  create(@CurrentUserId() userId: string, @Body() body: unknown) {
    return this.orgs.createPost(userId, {
      kind: str(body, "kind"),
      title: str(body, "title"),
      description: str(body, "description"),
      species: str(body, "species") || undefined,
      eventAt: str(body, "eventAt") || undefined,
      link: str(body, "link") || undefined,
      lat: num(body, "lat"),
      lng: num(body, "lng"),
    });
  }

  @Delete("me/organization/posts/:id")
  @HttpCode(HttpStatus.NO_CONTENT)
  async remove(@CurrentUserId() userId: string, @Param("id") id: string): Promise<void> {
    await this.orgs.removePost(userId, id);
  }

  @Post("me/organization/posts/:id/photos")
  requestUpload(@CurrentUserId() userId: string, @Param("id") id: string, @Body() body: unknown) {
    return this.orgs.requestUpload(userId, id, str(body, "contentType"));
  }

  @Post("me/organization/posts/:id/photos/:photoId/confirm")
  @HttpCode(HttpStatus.OK)
  confirm(@CurrentUserId() userId: string, @Param("id") id: string, @Param("photoId") photoId: string) {
    return this.orgs.confirmUpload(userId, id, photoId);
  }

  /** Mural da região: só o geohash de 5 caracteres (~5 km), nunca a posição exata. */
  @Get("ong-posts")
  @SkipThrottle()
  feed(@CurrentUserId() userId: string, @Query() query: Record<string, unknown>) {
    if (!isValidGeohash(query.geohash, 5)) throw new BadRequestException("Informe a região como geohash de 5 caracteres");
    if (query.kind !== undefined && !isOngPostKind(query.kind)) throw new BadRequestException("Tipo de publicação inválido");
    return this.orgs.feed(userId, query.geohash, query.kind);
  }
}
