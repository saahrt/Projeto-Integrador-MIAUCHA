import { validateAbuseReport, type AbuseReportInput } from "@miaucha/shared";
import type { ApiSession } from "@/features/auth/apiSession";

export type AbuseReceipt = { id: string; createdAt: string };
export type AbuseClient = { report(input: AbuseReportInput): Promise<AbuseReceipt> };

export function createHttpAbuseClient({ session }: { session: ApiSession }): AbuseClient {
  return { report: (input) => session.authed<AbuseReceipt>("POST", "/abuse-reports", input) };
}

/** Modo demonstração: valida como a API e não envia nada. */
export function createMockAbuseClient(): AbuseClient {
  let n = 0;
  return {
    async report(input) {
      const errors = Object.values(validateAbuseReport(input));
      if (errors.length > 0) throw new Error(errors[0]);
      return { id: `demo-${++n}`, createdAt: new Date().toISOString() };
    },
  };
}
