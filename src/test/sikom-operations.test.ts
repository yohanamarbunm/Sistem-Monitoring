import { describe, expect, it } from "vitest";
import { runOperation } from "../lib/sikom-operations.server";

describe("server operation routing", () => {
  it("reports unknown operations after building the handler registry", async () => {
    await expect(runOperation("notRegistered", {}, {})).rejects.toThrow("Unknown operation");
  });
});
