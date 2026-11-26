import { apiFetch } from "./client";

export interface Me {
  id: string;
  email: string;
  name: string;
  role: "user" | "admin";
  timezone: string;
  has_password: boolean;
  google_linked: boolean;
  onboarding_done: boolean;
  created_at: string;
}

const json = (body: unknown): RequestInit => ({ body: JSON.stringify(body) });

export const authApi = {
  session: () => apiFetch<Me | null>("/auth/session"),
  providers: () => apiFetch<{ google: boolean }>("/auth/providers"),
  register: (b: { email: string; password: string; name: string }) => apiFetch<Me>("/auth/register", { method: "POST", ...json(b) }),
  login: (b: { email: string; password: string }) => apiFetch<Me>("/auth/login", { method: "POST", ...json(b) }),
  logout: () => apiFetch<null>("/auth/logout", { method: "POST" }),
  forgot: (email: string) => apiFetch<{ message: string }>("/auth/password/forgot", { method: "POST", ...json({ email }) }),
  reset: (token: string, password: string) => apiFetch<{ message: string }>("/auth/password/reset", { method: "POST", ...json({ token, password }) }),
  updateProfile: (b: { name?: string; timezone?: string }) => apiFetch<Me>("/me", { method: "PATCH", ...json(b) }),
  changePassword: (b: { current_password?: string; new_password: string }) => apiFetch<null>("/me/password", { method: "POST", ...json(b) }),
  deleteAccount: (b: { password?: string; confirm_email?: string }) => apiFetch<null>("/me", { method: "DELETE", ...json(b) }),
};

/** Адрес начала входа через Google; переход полной загрузкой страницы, не fetch. */
export function googleStartUrl(next: string): string {
  return `/api/auth/google/start?${new URLSearchParams({ next })}`;
}
