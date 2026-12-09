import { createContext, useContext, type ReactNode } from "react";
import type { AbuseClient } from "./abuseClient";

const AbuseContext = createContext<AbuseClient | null>(null);

export function AbuseClientProvider({ client, children }: { client: AbuseClient; children: ReactNode }) {
  return <AbuseContext.Provider value={client}>{children}</AbuseContext.Provider>;
}

export function useAbuseClient(): AbuseClient {
  const client = useContext(AbuseContext);
  if (!client) throw new Error("useAbuseClient precisa estar dentro de <AbuseClientProvider>");
  return client;
}
