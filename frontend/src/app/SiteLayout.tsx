import { useEffect, useRef, useState, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import { ChevronDown, FolderOpen, LogOut, UserRound } from "lucide-react";
import { authApi } from "../api/auth";
import { useSession } from "../features/auth/session";
import { Button, cn, Skeleton, useToast } from "../ui";

/** Общий макет светлого сайта: шапка, содержимое, подвал (DESIGN §6.1). */
export function SiteLayout() {
  return (
    <div data-theme="light" className="flex min-h-dvh flex-col bg-bg text-text">
      <a
        href="#main"
        className="sr-only rounded-control bg-accent px-3 py-2 text-accent-text focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50"
      >
        Перейти к содержимому
      </a>
      <header className="border-b border-border bg-surface">
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-4 px-4 md:px-6">
          <Link to="/" className="flex items-center gap-2 text-md font-semibold">
            <Logo />
            EventSpace
          </Link>
          <div className="flex items-center gap-1">
            <nav aria-label="Основное меню" className="hidden items-center gap-1 text-base md:flex">
              <NavItem to="/#how">Как это работает</NavItem>
              <NavItem to="/#plans">Тарифы</NavItem>
            </nav>
            <AccountArea />
          </div>
        </div>
      </header>
      <main id="main" className="flex-1">
        <Outlet />
      </main>
      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-1 px-4 py-6 text-sm text-muted md:flex-row md:justify-between md:px-6">
          <span>EventSpace — дипломный проект</span>
          <span>Оформление пространств и мероприятий в 3D</span>
        </div>
      </footer>
    </div>
  );
}

function AccountArea() {
  const { data: me, isPending } = useSession();
  const navigate = useNavigate();
  if (isPending) return <Skeleton className="ml-2 h-9 w-28" />;
  if (!me) {
    return (
      <div className="ml-2 flex items-center gap-2">
        <Link to="/login" className="inline-flex h-9 items-center rounded-control px-3 text-base font-medium text-text hover:bg-surface-2">
          Войти
        </Link>
        <Button variant="primary" size="sm" className="h-9" onClick={() => navigate("/register")}>
          Начать
        </Button>
      </div>
    );
  }
  return <UserMenu name={me.name} />;
}

function UserMenu({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const toast = useToast();
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  async function logout() {
    try {
      await authApi.logout();
    } catch {
      toast.show({ kind: "error", text: "Не удалось выйти. Проверьте интернет и попробуйте ещё раз." });
      return;
    }
    // Полная перезагрузка: в браузере не остаётся данных прежнего пользователя, а защищённая
    // страница не успевает перенаправить на вход (переходы роутера выполняются в startTransition).
    window.location.assign("/");
  }

  return (
    <div ref={ref} className="relative ml-2">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex h-9 max-w-[220px] items-center gap-2 rounded-control px-2 text-base hover:bg-surface-2"
      >
        <span aria-hidden className="flex size-7 shrink-0 items-center justify-center rounded-full bg-accent text-sm font-semibold text-accent-text">
          {name.trim().charAt(0).toUpperCase() || "?"}
        </span>
        <span className="truncate">{name}</span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-muted" />
      </button>
      {open ? (
        <div role="menu" className="absolute top-full right-0 z-40 mt-1 w-48 rounded-card border border-border bg-surface p-1 shadow-float">
          <MenuItem icon={<FolderOpen className="size-4" />} onClick={() => navigate("/projects")}>
            Мои проекты
          </MenuItem>
          <MenuItem icon={<UserRound className="size-4" />} onClick={() => navigate("/account")}>
            Кабинет
          </MenuItem>
          <MenuItem icon={<LogOut className="size-4" />} onClick={logout}>
            Выйти
          </MenuItem>
        </div>
      ) : null}
    </div>
  );
}

function MenuItem({ icon, onClick, children }: { icon: ReactNode; onClick: () => void; children: string }) {
  return (
    <button type="button" role="menuitem" onClick={onClick} className="flex w-full items-center gap-2 rounded-control px-3 py-2 text-left text-base hover:bg-surface-2">
      <span aria-hidden className="text-muted">
        {icon}
      </span>
      {children}
    </button>
  );
}

function NavItem({ to, children }: { to: string; children: string }) {
  return (
    <NavLink to={to} className={() => cn("rounded-control px-3 py-2 text-muted hover:bg-surface-2 hover:text-text")}>
      {children}
    </NavLink>
  );
}

function Logo() {
  return (
    <svg aria-hidden width="28" height="28" viewBox="0 0 28 28" className="text-accent">
      <rect x="2" y="2" width="24" height="24" rx="7" fill="currentColor" />
      <path d="M8 18.5 14 8l6 10.5H8Z" fill="none" stroke="var(--accent-text)" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="14" cy="18.5" r="1.6" fill="var(--accent-text)" />
    </svg>
  );
}
