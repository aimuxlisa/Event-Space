import { lazy, Suspense } from "react";
import { createBrowserRouter, type RouteObject } from "react-router";
import { SiteLayout } from "./SiteLayout";
import { RouteErrorPage } from "../pages/ErrorPage";
import { LandingPage } from "../pages/LandingPage";
import { NotFoundPage } from "../pages/NotFoundPage";
import { AccountPage } from "../features/account/AccountPage";
import { LoginPage } from "../features/auth/LoginPage";
import { RegisterPage } from "../features/auth/RegisterPage";
import { ResetPage } from "../features/auth/ResetPage";
import { GuestOnly, RequireAuth } from "../features/auth/session";
import { OnboardingPage } from "../features/onboarding/OnboardingPage";
import { EditSpacePage } from "../features/projects/EditSpacePage";
import { ProjectsPage } from "../features/projects/ProjectsPage";

// Редактор с 3D загружается отдельным файлом.
const EditorPage = lazy(() => import("../editor/EditorPage"));

// Витрина компонентов доступна только при разработке (TASKS 2.4) и не попадает в сборку.
const DevUiPage = import.meta.env.DEV ? lazy(() => import("../pages/DevUiPage")) : null;

export function buildRoutes(): RouteObject[] {
  const children: RouteObject[] = [
    { index: true, element: <LandingPage /> },
    { path: "login", element: <GuestOnly><LoginPage /></GuestOnly> },
    { path: "register", element: <GuestOnly><RegisterPage /></GuestOnly> },
    { path: "reset", element: <ResetPage /> },
    { path: "account", element: <RequireAuth><AccountPage /></RequireAuth> },
    { path: "projects", element: <RequireAuth><ProjectsPage /></RequireAuth> },
    { path: "onboarding", element: <RequireAuth><OnboardingPage /></RequireAuth> },
    { path: "editor/:id/space", element: <RequireAuth><EditSpacePage /></RequireAuth> },
    { path: "*", element: <NotFoundPage /> },
  ];
  if (DevUiPage) {
    children.unshift({
      path: "dev/ui",
      element: (
        <Suspense fallback={<p className="px-6 py-10 text-muted">Загрузка…</p>}>
          <DevUiPage />
        </Suspense>
      ),
    });
  }
  // Редактор занимает весь экран — без шапки и подвала сайта.
  const editor: RouteObject = {
    path: "editor/:id",
    errorElement: <RouteErrorPage />,
    element: (
      <RequireAuth>
        <Suspense fallback={<p data-theme="dark" className="min-h-dvh bg-bg p-6 text-muted">Загрузка редактора…</p>}>
          <EditorPage />
        </Suspense>
      </RequireAuth>
    ),
  };
  return [editor, { element: <SiteLayout />, errorElement: <RouteErrorPage />, children }];
}

export function createAppRouter() {
  return createBrowserRouter(buildRoutes());
}
