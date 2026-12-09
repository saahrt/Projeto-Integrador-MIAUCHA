-- Área de ONGs: perfil público da organização (por escolha de quem cadastra) e o mural de publicações
-- (adoção, eventos e campanhas). Uma organização por conta; some com a conta (cascade).
create table organizations (
  user_id uuid primary key references users (id) on delete cascade,
  name text not null,
  kind text not null check (kind in ('ong', 'shelter', 'protector')),
  city text not null,
  phone text,
  link text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table ong_posts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations (user_id) on delete cascade,
  kind text not null check (kind in ('adoption', 'event', 'campaign')),
  title text not null,
  description text not null,
  species text,
  event_at timestamptz,
  link text,
  -- Local público escolhido pela organização (abrigo, feira): não é a posição de um usuário.
  location geography(Point, 4326) not null,
  created_at timestamptz not null default now()
);

create index ong_posts_location_idx on ong_posts using gist (location);
create index ong_posts_org_id_idx on ong_posts (org_id);

create table ong_post_photos (
  id uuid primary key,
  post_id uuid not null references ong_posts (id) on delete cascade,
  object_key text not null unique,
  content_type text not null,
  uploaded_at timestamptz,
  confirming_until timestamptz,
  created_at timestamptz not null default now()
);

create index ong_post_photos_post_id_idx on ong_post_photos (post_id);

alter table organizations enable row level security;
alter table ong_posts enable row level security;
alter table ong_post_photos enable row level security;
