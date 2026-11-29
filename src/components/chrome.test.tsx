// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { patchCloudSession } from "../firebase/session";
import { createVenueProject } from "../model/template";
import { initialUi, useStore } from "../state/store";
import { SYNC_STATUS_CH, SyncStatus, syncStatusLabel } from "./AccountButton";
import { ShareDialog } from "./ShareDialog";

vi.mock("../firebase/api", () => ({
  readMembers: vi.fn(async () => ({
    ownerEmail: "owner@example.com",
    memberEmails: ["owner@example.com", "ada@example.com"],
  })),
  saveMembers: vi.fn(async () => undefined),
  uploadProject: vi.fn(),
  signInWithGoogle: vi.fn(),
  signOutCloud: vi.fn(),
}));

const css = readFileSync(join(dirname(fileURLToPath(import.meta.url)), "../index.css"), "utf8");
const style = document.createElement("style");
style.textContent = css;
document.head.appendChild(style);

afterEach(() => {
  cleanup();
  patchCloudSession({ user: null, linkedId: null, status: "local", others: [], configured: false });
});

describe("sync status slot", () => {
  const labels = [
    syncStatusLabel({ signedIn: false, linked: false, status: "local", editors: 0 }),
    syncStatusLabel({ signedIn: true, linked: false, status: "local", editors: 0 }),
    syncStatusLabel({ signedIn: true, linked: true, status: "saving", editors: 0 }),
    syncStatusLabel({ signedIn: true, linked: true, status: "offline", editors: 0 }),
    syncStatusLabel({ signedIn: true, linked: true, status: "synced", editors: 0 }),
    syncStatusLabel({ signedIn: true, linked: true, status: "synced", editors: 1 }),
    syncStatusLabel({ signedIn: true, linked: true, status: "synced", editors: 99 }),
  ];

  it("uses one label for each cloud state, including signed out", () => {
    expect(labels).toEqual([
      "On this device",
      "On this device",
      "Saving",
      "Offline",
      "Synced",
      "Synced · 1 editing",
      "Synced · 99 editing",
    ]);
    expect(SYNC_STATUS_CH).toBeGreaterThanOrEqual(Math.max(...labels.map((label) => label.length)));
  });

  it("keeps the same width when the status text changes", () => {
    patchCloudSession({ configured: true, user: null, linkedId: null, status: "local", others: [] });
    const { rerender } = render(<SyncStatus />);
    const status = () => document.querySelector(".sync-status") as HTMLElement;
    const width = getComputedStyle(status()).width;
    expect(status().textContent).toBe("On this device");
    expect(width === "22ch" || parseFloat(width) > 80).toBe(true);

    patchCloudSession({
      configured: true,
      user: { uid: "u", email: "owner@example.com", name: "Owner", photoURL: null },
      linkedId: "plan",
      status: "saving",
      others: [],
    });
    rerender(<SyncStatus />);
    expect(status().textContent).toBe("Saving");
    expect(getComputedStyle(status()).width).toBe(width);

    patchCloudSession({ status: "synced", others: ["ada@example.com"] });
    rerender(<SyncStatus />);
    expect(status().textContent).toBe("Synced · 1 editing");
    expect(getComputedStyle(status()).width).toBe(width);
    expect(getComputedStyle(status()).fontVariantNumeric).toContain("tabular-nums");
  });
});

describe("share member rows", () => {
  it("keeps the remove control compact and separates the owner badge from the email", async () => {
    const doc = createVenueProject("share");
    useStore.setState({ doc, past: [], future: [], ui: initialUi() });
    patchCloudSession({
      configured: true,
      user: { uid: "u", email: "owner@example.com", name: "Owner", photoURL: null },
      linkedId: doc.id,
      status: "synced",
      others: [],
    });
    render(<ShareDialog onClose={() => undefined} />);
    const remove = await screen.findByRole("button", { name: "Remove access for ada@example.com" });
    expect(remove.getAttribute("title")).toBe("Remove access");
    const buttonStyle = getComputedStyle(remove);
    expect(parseFloat(buttonStyle.width)).toBeLessThan(48);
    expect(buttonStyle.width).not.toBe("100%");
    expect(buttonStyle.flexGrow).toBe("0");

    const row = remove.closest(".share-row") as HTMLElement;
    expect(getComputedStyle(row).columnGap).toBe("12px");
    expect(getComputedStyle(row).gridTemplateColumns).toContain("auto");
    const owner = screen.getByText("Owner");
    expect(owner.className).toContain("share-badge");
    const ownerRow = owner.closest(".share-row") as HTMLElement;
    expect(ownerRow.textContent).toContain("owner@example.com");
    expect(getComputedStyle(ownerRow).columnGap).toBe("12px");
    await waitFor(() => expect(owner.previousElementSibling?.textContent).toBe("owner@example.com"));
  });
});
