import { createContext, useCallback, useContext, useEffect, useMemo, useReducer, useState, type ReactNode } from "react";
import type { Consent } from "./ConsentForm";
import type { LoginInput, SignUpInput } from "@miaucha/shared";
import { authReducer, initialAuthState, type AuthState, type SessionUser } from "./session";

/** Contrato com a API (apps/api). Até o backend existir, o app usa o mockAuthClient. */
export type AuthClient = {
  restore(): Promise<SessionUser | null>;
  login(input: LoginInput): Promise<SessionUser>;
  signUp(input: SignUpInput): Promise<void>;
  verifyEmail(email: string, code: string): Promise<SessionUser>;
  resendCode(email: string): Promise<void>;
  requestPasswordReset(email: string): Promise<void>;
  resetPassword(email: string, code: string, password: string): Promise<SessionUser>;
  loginWithGoogle(): Promise<SessionUser>;
  /** Se o login com Google está configurado (sem ele, a tela de login esconde o botão). */
  supportsGoogle?: boolean;
  saveConsent(consent: Consent): Promise<void>;
  logout(): Promise<void>;
  /** NF-01: exclui a conta e os dados dela. Se falhar, a sessão continua. */
  deleteAccount(): Promise<void>;
  /** Avisa quando a sessão salva deixa de valer (refresh recusado pela API). Devolve como parar de ouvir. */
  onSessionExpired?(listener: () => void): () => void;
};

type AuthContextValue = {
  state: AuthState;
  busy: boolean;
  error?: string;
  /** Apaga o erro (ao abrir outra tela de entrada, o erro da anterior não deve aparecer). */
  clearError(): void;
  restore(): Promise<void>;
  login(input: LoginInput): Promise<void>;
  signUp(input: SignUpInput): Promise<void>;
  verifyEmail(code: string): Promise<void>;
  /** Devolve se o código foi reenviado (o erro fica em `error`). */
  resendCode(): Promise<boolean>;
  /** Resolve `true` se o código foi pedido (para a tela seguir ao próximo passo). */
  requestPasswordReset(email: string): Promise<boolean>;
  resetPassword(email: string, code: string, password: string): Promise<void>;
  loginWithGoogle(): Promise<void>;
  /** Mostrar o botão "Continuar com Google". */
  canUseGoogle: boolean;
  acceptConsent(consent: Consent): Promise<void>;
  logout(): Promise<void>;
  /** Devolve se a conta foi excluída (o erro fica em `error`). */
  deleteAccount(): Promise<boolean>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ client, children }: { client: AuthClient; children: ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, initialAuthState);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  const attempt = useCallback(async (task: () => Promise<void>): Promise<boolean> => {
    setBusy(true);
    setError(undefined);
    try {
      await task();
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Algo deu errado. Tente de novo.");
      return false;
    } finally {
      setBusy(false);
    }
  }, []);
  const run = useCallback(async (task: () => Promise<void>) => void (await attempt(task)), [attempt]);

  useEffect(() => client.onSessionExpired?.(() => dispatch({ type: "signedOut" })), [client]);

  const pendingEmail = state.status === "pendingVerification" ? state.email : "";

  const value = useMemo<AuthContextValue>(
    () => ({
      state,
      busy,
      error,
      clearError: () => setError(undefined),
      restore: () => run(async () => dispatch({ type: "restored", user: await client.restore() })),
      login: (input) => run(async () => dispatch({ type: "signedIn", user: await client.login(input) })),
      signUp: (input) =>
        run(async () => {
          await client.signUp(input);
          dispatch({ type: "signedUp", email: input.email });
        }),
      verifyEmail: (code) =>
        run(async () => dispatch({ type: "signedIn", user: await client.verifyEmail(pendingEmail, code) })),
      resendCode: () => attempt(() => client.resendCode(pendingEmail)),
      requestPasswordReset: (email) => attempt(() => client.requestPasswordReset(email)),
      resetPassword: (email, code, password) =>
        run(async () => dispatch({ type: "signedIn", user: await client.resetPassword(email, code, password) })),
      loginWithGoogle: () => run(async () => dispatch({ type: "signedIn", user: await client.loginWithGoogle() })),
      canUseGoogle: !!client.supportsGoogle,
      acceptConsent: (consent) =>
        run(async () => {
          await client.saveConsent(consent);
          dispatch({ type: "consentGiven" });
        }),
      logout: () =>
        run(async () => {
          await client.logout();
          dispatch({ type: "signedOut" });
        }),
      deleteAccount: () =>
        attempt(async () => {
          await client.deleteAccount();
          dispatch({ type: "signedOut" });
        }),
    }),
    [state, busy, error, run, attempt, client, pendingEmail],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth precisa estar dentro de <AuthProvider>");
  return ctx;
}
