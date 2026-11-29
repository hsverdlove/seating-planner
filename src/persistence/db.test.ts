// @vitest-environment happy-dom
import { describe, expect, it, vi } from "vitest";
import { createBlankProject } from "../model/template";
import { saveProjectFile } from "./db";

describe("save project file", () => {
  it("asks the app for a filename instead of window.prompt", async () => {
    const prompt = vi.spyOn(window, "prompt").mockReturnValue("native.json");
    const ask = vi.fn(async () => "wedding.json");
    await saveProjectFile(createBlankProject("save-test"), ask);
    expect(prompt).not.toHaveBeenCalled();
    expect(ask).toHaveBeenCalledWith("Untitled-event.json");
    prompt.mockRestore();
  });
});
