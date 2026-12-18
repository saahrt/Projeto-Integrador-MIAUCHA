import { createContext, useContext, type ReactNode } from "react";
import type { OngsClient } from "./ongsClient";

const OngsContext = createContext<OngsClient | null>(null);

export function OngsClientProvider({ client, children }: { client: OngsClient; children: ReactNode }) {
  return <OngsContext.Provider value={client}>{children}</OngsContext.Provider>;
}

export function useOngsClient(): OngsClient {
  const client = useContext(OngsContext);
  if (!client) throw new Error("useOngsClient precisa estar dentro de <OngsClientProvider>");
  return client;
}
