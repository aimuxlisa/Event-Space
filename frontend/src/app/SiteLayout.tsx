import { Link, NavLink, Outlet } from "react-router";
import { cn } from "../ui";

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
        <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-6 px-4 md:px-6">
          <Link to="/" className="flex items-center gap-2 text-md font-semibold">
            <Logo />
            EventSpace
          </Link>
          <nav aria-label="Основное меню" className="flex items-center gap-1 text-base">
            <NavItem to="/#how">Как это работает</NavItem>
            <NavItem to="/#plans">Тарифы</NavItem>
          </nav>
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

function NavItem({ to, children }: { to: string; children: string }) {
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        cn("hidden rounded-control px-3 py-2 text-muted hover:bg-surface-2 hover:text-text sm:inline-flex", isActive && to === "/" && "text-text")
      }
    >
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
