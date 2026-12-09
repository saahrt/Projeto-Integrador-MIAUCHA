import { type DynamicModule, type INestApplication, Inject, Module, type OnApplicationShutdown } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { ThrottlerModule } from "@nestjs/throttler";
import { Pool } from "pg";
import { AbuseController } from "./abuse/abuse.controller";
import { InProcessAlertQueue } from "./alerts/alert-queue";
import { AlertsController } from "./alerts/alerts.controller";
import { AlertsService } from "./alerts/alerts.service";
import { ExpoPushSender, type PushSender } from "./alerts/push-sender";
import { AccessTokenGuard } from "./auth/access-token.guard";
import { AuthController } from "./auth/auth.controller";
import { AuthService } from "./auth/auth.service";
import { GoogleAuthLibraryVerifier } from "./auth/google-verifier";
import { ChatController } from "./chat/chat.controller";
import { ChatGateway } from "./chat/chat.gateway";
import { ChatService } from "./chat/chat.service";
import { ChatThrottlerGuard } from "./chat/chat-throttler.guard";
import { ExpoChatPushSender } from "./chat/expo-chat-push-sender";
import { CHAT_PUSH_SENDER } from "./chat/push-sender";
import type { AppConfig } from "./config";
import { ConsoleMailer } from "./mail/mailer";
import { GmailApiMailer } from "./mail/gmail-mailer";
import { ResendMailer } from "./mail/resend-mailer";
import { HealthController } from "./health.controller";
import { AccountService } from "./me/account.service";
import { MeController } from "./me/me.controller";
import { OccurrencesController } from "./occurrences/occurrences.controller";
import { OccurrencesService } from "./occurrences/occurrences.service";
import { OrganizationsController } from "./organizations/organizations.controller";
import { OrganizationsService } from "./organizations/organizations.service";
import { PetsController } from "./pets/pets.controller";
import { PetsService } from "./pets/pets.service";
import { S3PhotoStorage } from "./storage/s3-photo-storage";
import { ServicesController } from "./services/services.controller";
import { ServicesService } from "./services/services.service";
import { ALERT_QUEUE, APP_CONFIG, GOOGLE_VERIFIER, MAILER, PG_POOL, PHOTO_STORAGE, PUSH_SENDER } from "./tokens";

@Module({})
export class AppModule implements OnApplicationShutdown {
  constructor(@Inject(PG_POOL) private readonly pool: Pool) {}

  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [
        JwtModule.register({ secret: config.jwtSecret }),
        ThrottlerModule.forRoot({
          throttlers: [{ ttl: config.throttle.ttlMs, limit: config.throttle.limit }],
          errorMessage: "Muitas tentativas. Espere um pouco e tente de novo.",
        }),
      ],
      controllers: [HealthController, AuthController, MeController, PetsController, OccurrencesController, ChatController, AlertsController, ServicesController, AbuseController, OrganizationsController],
      providers: [
        AuthService,
        AccessTokenGuard,
        AccountService,
        PetsService,
        OccurrencesService,
        ServicesService,
        OrganizationsService,
        ChatService,
        ChatGateway,
        ChatThrottlerGuard,
        { provide: CHAT_PUSH_SENDER, useFactory: (pool: Pool, expo: PushSender) => new ExpoChatPushSender(pool, expo), inject: [PG_POOL, PUSH_SENDER] },
        { provide: PHOTO_STORAGE, useFactory: () => new S3PhotoStorage(config.storage) },
        { provide: APP_CONFIG, useValue: config },
        { provide: PG_POOL, useFactory: () => new Pool({ connectionString: config.databaseUrl }) },
        {
          provide: MAILER,
          useFactory: () =>
            config.gmail ? new GmailApiMailer(config.gmail) : config.resend ? new ResendMailer(config.resend) : new ConsoleMailer(),
        },
        { provide: GOOGLE_VERIFIER, useFactory: () => new GoogleAuthLibraryVerifier(config.googleClientIds) },
        AlertsService,
        InProcessAlertQueue,
        { provide: ALERT_QUEUE, useExisting: InProcessAlertQueue },
        { provide: PUSH_SENDER, useFactory: () => new ExpoPushSender({ accessToken: config.expoAccessToken }) },
      ],
    };
  }

  async onApplicationShutdown() {
    await this.pool.end();
  }
}

/** Configuração comum ao main.ts e aos testes. */
export function configureApp<T extends INestApplication>(app: T, config?: Pick<AppConfig, "trustProxy" | "corsOrigins">): T {
  app.enableShutdownHooks();
  const express = app.getHttpAdapter().getInstance();
  // Não anuncia o framework, e cabeçalhos básicos de proteção em toda resposta (a API só fala JSON por HTTPS).
  express.disable("x-powered-by");
  express.use((_req: unknown, res: { setHeader(name: string, value: string): void }, next: () => void) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("X-Frame-Options", "DENY");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Strict-Transport-Security", "max-age=31536000; includeSubDomains");
    next();
  });
  // App web (navegador): só as origens listadas em CORS_ORIGINS. O login é por token no cabeçalho, sem cookies.
  if (config?.corsOrigins.length) app.enableCors({ origin: config.corsOrigins });
  // Atrás de proxy (Render), o IP do cliente vem no X-Forwarded-For; sem isso o rate limit veria só o IP do proxy.
  if (config?.trustProxy) app.getHttpAdapter().getInstance().set("trust proxy", config.trustProxy);
  return app;
}
