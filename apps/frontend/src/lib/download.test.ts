import { afterEach, describe, expect, it, vi } from "vitest";
import { triggerBlobDownload } from "./download.js";

describe("triggerBlobDownload", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("creates an object URL, clicks a temporary anchor with the given filename, then revokes it", () => {
    const objectUrl = "blob:mock-url";
    const createObjectURL = vi.fn().mockReturnValue(objectUrl);
    const revokeObjectURL = vi.fn();
    vi.stubGlobal("URL", { ...URL, createObjectURL, revokeObjectURL });

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});

    const blob = new Blob(["zip-bytes"]);
    triggerBlobDownload(blob, "agent-backend.zip");

    expect(createObjectURL).toHaveBeenCalledWith(blob);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith(objectUrl);
  });
});
