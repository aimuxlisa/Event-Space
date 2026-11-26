import { Link } from "react-router";
import { MapPinOff } from "lucide-react";
import { EmptyState } from "../ui";

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-[1200px] px-4 py-16 md:px-6">
      <title>Страница не найдена — EventSpace</title>
      <EmptyState
        headingLevel={1}
        icon={<MapPinOff />}
        title="Такой страницы нет"
        text="Возможно, ссылка устарела или в адресе опечатка."
        action={
          <Link to="/" className="inline-flex h-10 items-center rounded-control bg-accent px-4 text-base font-medium text-accent-text hover:brightness-110">
            На главную
          </Link>
        }
      />
    </div>
  );
}
