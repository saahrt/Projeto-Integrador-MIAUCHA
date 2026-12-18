import { createContext, useContext, type ReactNode } from "react";
import type { ServicesClient } from "./servicesClient";

const ServicesContext = createContext<ServicesClient | null>(null);

export function ServicesClientProvider({ client, children }: { client: ServicesClient; children: ReactNode }) {
  return <ServicesContext.Provider value={client}>{children}</ServicesContext.Provider>;
}

export function useServicesClient(): ServicesClient {
  const client = useContext(ServicesContext);
  if (!client) throw new Error("useServicesClient precisa estar dentro de <ServicesClientProvider>");
  return client;
}
