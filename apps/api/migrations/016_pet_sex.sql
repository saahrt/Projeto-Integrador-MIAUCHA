-- Sexo do animal no cadastro do pet e na ocorrência (que guarda os próprios dados do animal).
-- Registros antigos e versões antigas do app ficam com 'unknown'.
alter table pets add column sex text not null default 'unknown' check (sex in ('male', 'female', 'unknown'));
alter table occurrences add column sex text not null default 'unknown' check (sex in ('male', 'female', 'unknown'));
