import { useEffect, useState } from "react";
import { Modal } from "./Modal";

type ConfirmRequest = {
  kind: "confirm";
  title: string;
  message: string;
  confirmLabel: string;
  danger: boolean;
  resolve: (value: boolean) => void;
};
type AlertRequest = { kind: "alert"; title: string; message: string; resolve: () => void };
type PromptRequest = {
  kind: "prompt";
  title: string;
  message: string;
  defaultValue: string;
  resolve: (value: string | null) => void;
};
type Request = ConfirmRequest | AlertRequest | PromptRequest;

const queue: Request[] = [];
let pump: (() => void) | null = null;

function enqueue(request: Request) {
  queue.push(request);
  pump?.();
}

export function askConfirm(message: string, options?: { title?: string; confirmLabel?: string; danger?: boolean }): Promise<boolean> {
  return new Promise((resolve) => {
    enqueue({
      kind: "confirm",
      title: options?.title ?? "Please confirm",
      message,
      confirmLabel: options?.confirmLabel ?? "OK",
      danger: options?.danger ?? false,
      resolve,
    });
  });
}

export function askAlert(message: string, title = "Notice"): Promise<void> {
  return new Promise((resolve) => {
    enqueue({ kind: "alert", title, message, resolve });
  });
}

export function askPrompt(message: string, defaultValue = "", title = "Save project"): Promise<string | null> {
  return new Promise((resolve) => {
    enqueue({ kind: "prompt", title, message, defaultValue, resolve });
  });
}

/** In-app replacements for window.confirm, window.alert, and window.prompt. */
export function DialogHost() {
  const [current, setCurrent] = useState<Request | null>(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    pump = () => {
      setCurrent((shown) => shown ?? queue.shift() ?? null);
    };
    pump();
    return () => {
      pump = null;
    };
  }, []);

  useEffect(() => {
    if (current?.kind === "prompt") setDraft(current.defaultValue);
  }, [current]);

  const finish = (value: boolean | string | null) => {
    const request = current;
    if (!request) return;
    if (request.kind === "confirm") request.resolve(value === true);
    else if (request.kind === "alert") request.resolve();
    else request.resolve(typeof value === "string" ? value : null);
    setCurrent(queue.shift() ?? null);
  };

  if (!current) return null;

  if (current.kind === "alert") {
    return (
      <Modal label={current.title} onClose={() => finish(null)}>
        <h2>{current.title}</h2>
        <p className="muted">{current.message}</p>
        <div className="dialog-actions">
          <button type="button" className="primary" onClick={() => finish(null)}>
            OK
          </button>
        </div>
      </Modal>
    );
  }

  if (current.kind === "prompt") {
    return (
      <Modal label={current.title} onClose={() => finish(null)}>
        <form
          className="dialog-form"
          onSubmit={(event) => {
            event.preventDefault();
            finish(draft);
          }}
        >
          <h2>{current.title}</h2>
          <label>
            {current.message}
            <input aria-label={current.message} value={draft} onChange={(event) => setDraft(event.target.value)} autoFocus />
          </label>
          <div className="dialog-actions">
            <button type="button" onClick={() => finish(null)}>
              Cancel
            </button>
            <button type="submit" className="primary">
              OK
            </button>
          </div>
        </form>
      </Modal>
    );
  }

  return (
    <Modal label={current.title} onClose={() => finish(false)}>
      <h2>{current.title}</h2>
      <p className="muted">{current.message}</p>
      <div className="dialog-actions">
        <button type="button" onClick={() => finish(false)}>
          Cancel
        </button>
        <button type="button" className={current.danger ? "danger" : "primary"} onClick={() => finish(true)}>
          {current.confirmLabel}
        </button>
      </div>
    </Modal>
  );
}
