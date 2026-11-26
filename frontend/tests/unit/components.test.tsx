import { useState } from "react";
import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Button, IconButton, NumberInput, Segmented, Switch, Tabs, ToastProvider, TOAST_AUTO_HIDE_MS, useToast } from "../../src/ui";
import { ApiError, apiFetch } from "../../src/api/client";

describe("Button", () => {
  it("в состоянии загрузки недоступна и сообщает об этом", async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Сохранить
      </Button>,
    );
    const btn = screen.getByRole("button", { name: "Сохранить" });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute("aria-busy", "true");
    await userEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });
});

describe("IconButton", () => {
  it("квадратная, без текстовых отступов, с подписью", () => {
    render(<IconButton label="Открыть проект" icon={<svg />} />);
    const btn = screen.getByRole("button", { name: "Открыть проект" });
    expect(btn.className).toContain("size-10");
    expect(btn.className).not.toMatch(/\bpx-4\b/);
    expect(btn).toHaveAttribute("title", "Открыть проект");
  });
});

describe("NumberInput", () => {
  function Harness({ onValue }: { onValue: (v: number | null) => void }) {
    const [v, setV] = useState<number | null>(10);
    return (
      <NumberInput
        label="Длина"
        unit="м"
        value={v}
        min={1}
        max={100}
        decimals={2}
        onChange={(n) => {
          setV(n);
          onValue(n);
        }}
      />
    );
  }

  it("принимает запятую и передаёт число", async () => {
    const onValue = vi.fn();
    render(<Harness onValue={onValue} />);
    const input = screen.getByLabelText("Длина");
    await userEvent.clear(input);
    await userEvent.type(input, "15,5{Enter}");
    expect(onValue).toHaveBeenCalledWith(15.5);
    expect(input).toHaveValue("15,5");
  });

  it("не передаёт значение вне пределов и показывает причину", async () => {
    const onValue = vi.fn();
    render(<Harness onValue={onValue} />);
    const input = screen.getByLabelText("Длина");
    await userEvent.clear(input);
    await userEvent.type(input, "500");
    await userEvent.tab();
    expect(onValue).not.toHaveBeenCalled();
    expect(screen.getByRole("alert")).toHaveTextContent("Не больше 100 м");
    expect(input).toHaveAttribute("aria-invalid", "true");
  });
});

describe("Segmented", () => {
  it("переключается стрелками", async () => {
    function H() {
      const [v, setV] = useState<"a" | "b" | "c">("a");
      return (
        <Segmented
          label="Режим"
          value={v}
          onChange={setV}
          options={[
            { value: "a", label: "2D" },
            { value: "b", label: "3D" },
            { value: "c", label: "Прогулка" },
          ]}
        />
      );
    }
    render(<H />);
    screen.getByRole("radio", { name: "2D" }).focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "3D" })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: "3D" })).toHaveFocus();
    await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByRole("radio", { name: "Прогулка" })).toHaveAttribute("aria-checked", "true");
  });
});

describe("Switch", () => {
  it("переключается и имеет подпись", async () => {
    const onChange = vi.fn();
    render(<Switch label="Тени" checked={false} onChange={onChange} />);
    await userEvent.click(screen.getByRole("switch", { name: "Тени" }));
    expect(onChange).toHaveBeenCalledWith(true);
  });
});

describe("Tabs", () => {
  it("показывает панель выбранной вкладки", async () => {
    function H() {
      const [v, setV] = useState<"p" | "s">("p");
      return (
        <Tabs
          label="Кабинет"
          value={v}
          onChange={setV}
          tabs={[
            { value: "p", label: "Профиль", content: "Данные профиля" },
            { value: "s", label: "Подписка", content: "Данные подписки" },
          ]}
        />
      );
    }
    render(<H />);
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Данные профиля");
    await userEvent.click(screen.getByRole("tab", { name: "Подписка" }));
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Данные подписки");
  });
});

describe("Toast", () => {
  function Trigger({ kind }: { kind: "success" | "error" }) {
    const t = useToast();
    return <button onClick={() => t.show({ kind, text: kind === "success" ? "Сохранено" : "Не сохранено" })}>show</button>;
  }

  it("успех исчезает сам, ошибка остаётся", () => {
    vi.useFakeTimers();
    try {
      render(
        <ToastProvider>
          <Trigger kind="success" />
          <Trigger kind="error" />
        </ToastProvider>,
      );
      const [ok, fail] = screen.getAllByRole("button", { name: "show" });
      act(() => {
        ok!.click();
        fail!.click();
      });
      expect(screen.getByRole("status")).toHaveTextContent("Сохранено");
      expect(screen.getByRole("alert")).toHaveTextContent("Не сохранено");
      act(() => vi.advanceTimersByTime(TOAST_AUTO_HIDE_MS + 10));
      expect(screen.queryByRole("status")).toBeNull();
      expect(screen.getByRole("alert")).toBeInTheDocument();
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("apiFetch", () => {
  it("превращает ответ с ошибкой в ApiError", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: { code: "conflict", message: "Конфликт данных.", fields: {} } }), { status: 409 })),
    );
    await expect(apiFetch("/x")).rejects.toMatchObject({ status: 409, code: "conflict", message: "Конфликт данных." });
    vi.unstubAllGlobals();
  });

  it("сообщает о нет связи по-русски", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
    );
    const err = await apiFetch("/x").catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).code).toBe("network_error");
    vi.unstubAllGlobals();
  });
});
