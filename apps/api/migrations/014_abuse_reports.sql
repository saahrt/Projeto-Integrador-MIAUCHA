-- Denúncia de maus-tratos registrada no Miaucha. Não substitui a denúncia oficial (o app mostra os canais);
-- fica para a equipe acompanhar e encaminhar. Nunca é devolvida pela API pública.
create table abuse_reports (
  id uuid primary key default gen_random_uuid(),
  -- Sem a conta, a denúncia fica (o fato denunciado não é dado de quem denunciou).
  reporter_id uuid references users (id) on delete set null,
  description text not null,
  -- Local do fato, marcado no mapa por quem denuncia.
  location geography(Point, 4326) not null,
  status text not null default 'pending' check (status in ('pending', 'forwarded', 'dismissed')),
  created_at timestamptz not null default now()
);

create index abuse_reports_pending_idx on abuse_reports (created_at) where status = 'pending';

alter table abuse_reports enable row level security;
