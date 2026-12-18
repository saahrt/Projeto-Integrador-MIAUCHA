// Importa veterinárias, pet shops, abrigos e casas de ração do OpenStreetMap para o diretório.
// Uso (em apps/api): pnpm services:import -- <lat> <lng> <raio em km>
// Ex.: pnpm services:import -- -22.5446 -44.1714 40   (Barra Mansa e região)
// Pode rodar de novo: atualiza o que já existe, pelo id do OSM. Dados © colaboradores do OpenStreetMap (ODbL).
import { Pool } from "pg";
import { draftsFromOverpass, fetchOverpass, importOsmServices, overpassQuery } from "../src/services/osm-import";

async function main() {
  const [lat, lng, radiusKm] = process.argv.slice(2).filter((a) => a !== "--").map(Number);
  if (![lat, lng, radiusKm].every(Number.isFinite)) throw new Error("Uso: pnpm services:import -- <lat> <lng> <raio em km>");
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL não definida (apps/api/.env)");
  const elements = await fetchOverpass(overpassQuery({ lat, lng }, radiusKm * 1000));
  const drafts = draftsFromOverpass(elements);
  const pool = new Pool({ connectionString: process.env.DATABASE_URL });
  try {
    const n = await importOsmServices(pool, drafts);
    console.log(`${elements.length} pontos do OpenStreetMap → ${n} estabelecimentos gravados.`);
  } finally {
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
