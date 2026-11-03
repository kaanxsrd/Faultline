import { describe, expect, test } from "bun:test";
import { pingUrl, tail } from "./ping";

describe("pingUrl", () => {
  test("ping URLs keep their base and take a kind", () => {
    const url = "https://faultline.vante.app/hb/flm_abc";
    expect(pingUrl(url, undefined)).toBe(url);
    expect(pingUrl(`${url}/start`, undefined, "fail")).toBe(`${url}/fail`);
    expect(pingUrl(url, undefined, 3)).toBe(`${url}/3`);
    expect(pingUrl(url, undefined, 0)).toBe(url);
  });

  test("slugs resolve through the DSN", () => {
    expect(pingUrl("model-training", "https://flp_key@faultline.vante.app", "start")).toBe(
      "https://faultline.vante.app/hb/flp_key/model-training/start",
    );
    expect(() => pingUrl("model-training", undefined)).toThrow(/FAULTLINE_DSN/);
  });
});

test("tail keeps the last bytes", () => {
  const t = tail(5);
  t.push(Buffer.from("hello "));
  t.push(Buffer.from("world"));
  expect(t.text()).toBe("world");
});
