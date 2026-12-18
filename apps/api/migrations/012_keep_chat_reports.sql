-- CH-08: a denúncia sobrevive à conversa. Antes, quem foi denunciado apagava a ocorrência e levava junto
-- (cascade) a conversa e a denúncia. Também sobrevive à conta de quem denunciou, sem o vínculo com ela.
-- A exclusão da conta de quem foi denunciado continua apagando a denúncia (dado pessoal, NF-01).
alter table chat_reports alter column conversation_id drop not null;
alter table chat_reports drop constraint chat_reports_conversation_id_fkey;
alter table chat_reports add constraint chat_reports_conversation_id_fkey
  foreign key (conversation_id) references conversations (id) on delete set null;

alter table chat_reports alter column reporter_id drop not null;
alter table chat_reports drop constraint chat_reports_reporter_id_fkey;
alter table chat_reports add constraint chat_reports_reporter_id_fkey
  foreign key (reporter_id) references users (id) on delete set null;
