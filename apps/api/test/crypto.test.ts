import { describe, expect, it } from "vitest";
import { decryptJson, encryptJson } from "../src/crypto";
import { HEALTH_KEY } from "./helpers";

describe("cifra dos dados de saúde", () => {
  it("cifra e decifra", async () => {
    const data = { conditions: ["diabetes_type2"], allergies: ["peanuts"] };
    const enc = await encryptJson(HEALTH_KEY, "user-1", data);
    expect(enc.startsWith("v1:")).toBe(true);
    expect(enc).not.toContain("diabetes");
    expect(await decryptJson(HEALTH_KEY, "user-1", enc)).toEqual(data);
  });

  it("não abre com outro utilizador", async () => {
    const enc = await encryptJson(HEALTH_KEY, "user-1", { a: 1 });
    await expect(decryptJson(HEALTH_KEY, "user-2", enc)).rejects.toThrow();
  });
});
