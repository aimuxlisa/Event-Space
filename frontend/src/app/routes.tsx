import { lazy, Suspense } from "react";
import { createBrowserRouter, type RouteObject } from "react-router";
import { SiteLayout } from "./SiteLayout";
import { RouteErrorPage } from "../pages/ErrorPage";
import { LandingPage } from "../pages/LandingPage";
import { NotFoundPage } from "../pages/NotFoundPage";

// Витрина компонентов доступна только при разработке (TASKS 2.4) и не попадает в сборку.
const DevUiPage = import.meta.env.DEV ? lazy(() => import("../pages/DevUiPage")) : null;

export function buildRoutes(): RouteObject[] {
  const children: RouteObject[] = [
    { index: true, element: <LandingPage /> },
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
  return [{ element: <SiteLayout />, errorElement: <RouteErrorPage />, children }];
}

export function createAppRouter() {
  return createBrowserRouter(buildRoutes());
}
