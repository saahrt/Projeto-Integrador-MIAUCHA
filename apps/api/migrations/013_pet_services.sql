-- Diretório de serviços do setor pet: veterinárias, pet shops, abrigos/ONGs e casas de ração.
-- Vem do OpenStreetMap (importação) ou de indicações dos usuários (cadastro básico gratuito).
create table pet_services (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('vet', 'petshop', 'shelter', 'feed')),
  name text not null,
  -- Endereço de um estabelecimento: é público, ao contrário do local das ocorrências.
  location geography(Point, 4326) not null,
  address text,
  phone text,
  website text,
  opening_hours text,
  source text not null check (source in ('osm', 'community')),
  -- "node/123" do OpenStreetMap: reimportar atualiza em vez de duplicar.
  osm_id text unique,
  -- Quem indicou. Sem a conta, a indicação fica (é dado de um comércio, não da pessoa).
  created_by uuid references users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index pet_services_location_idx on pet_services using gist (location);

alter table pet_services enable row level security;
