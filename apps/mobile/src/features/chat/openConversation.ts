let current: string | null = null;

/**
 * Qual conversa está na tela agora. O servidor manda push de toda mensagem (o socket continua
 * conectado em segundo plano), e o app usa isto para não notificar a conversa que a pessoa já está lendo.
 */
export const openConversation = {
  current: () => current,
  set(id: string) {
    current = id;
  },
  /** Só limpa se ainda for a mesma: a tela antiga pode desmontar depois que a nova abriu. */
  clear(id: string) {
    if (current === id) current = null;
  },
};
