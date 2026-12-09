import assert from "node:assert/strict";
import test from "node:test";
import {
  extractJsonObject,
  normalizePlacementOptions,
  sanitizeQuote,
} from "../ai-parsers.ts";
import { checkRateLimit, getClientIp, validateFrames } from "../rate-limit.ts";

test("sanitizeQuote removes emojis, excessive bangs, and outer quotes", () => {
  assert.equal(
    sanitizeQuote(' "Pagi yang tenang membawa syukur!!!" ✨☕ '),
    "Pagi yang tenang membawa syukur."
  );
});

test("extractJsonObject parses clean JSON, fenced JSON, and safely recovers from malformed braces", () => {
  assert.deepEqual(extractJsonObject('{"presetId":"warm-tenang"}'), {
    presetId: "warm-tenang",
  });
  assert.deepEqual(
    extractJsonObject('```json\n{"quotes":["Satu"]}\n```'),
    { quotes: ["Satu"] }
  );
  assert.deepEqual(
    extractJsonObject("Here is {not valid} and also {broken json}"),
    {}
  );
});

test("normalizePlacementOptions enforces centered option 1 and safe bounds", () => {
  const result = normalizePlacementOptions([
    { label: "Langit atas", x: 10, y: 95, align: "left", textColor: "#FFFFFF", hasShadow: true },
    { label: "Kiri", x: 5, y: 5, align: "left", textColor: "#1A1A1A", hasShadow: false },
    { label: "Kanan", x: 99, y: 50, align: "right", textColor: "#FF0000", hasShadow: true },
  ]);

  assert.equal(result.options[0].x, 50);
  assert.equal(result.options[0].align, "center");
  assert.equal(result.options[0].y, 74);

  assert.equal(result.options[1].x, 36);
  assert.equal(result.options[1].y, 16);
  assert.equal(result.options[1].textColor, "#1A1A1A");

  assert.equal(result.options[2].x, 64);
  assert.equal(result.options[2].textColor, "#FFFFFF");
});

test("getClientIp prefers trusted proxy headers and rightmost x-forwarded-for", () => {
  const req = new Request("https://rangkai.app/api/ai/quote", {
    headers: {
      "x-forwarded-for": "1.2.3.4, 5.6.7.8",
      "x-vercel-forwarded-for": "9.10.11.12",
    },
  });
  assert.equal(getClientIp(req), "9.10.11.12");

  const reqXff = new Request("https://rangkai.app/api/ai/quote", {
    headers: { "x-forwarded-for": "spoofed-ip, 203.0.113.9" },
  });
  assert.equal(getClientIp(reqXff), "203.0.113.9");
});

test("validateFrames rejects >2 frames and oversized payloads", () => {
  assert.ok(validateFrames(["a", "b", "c"]).error);
  assert.ok(validateFrames(["x".repeat(250_000)]).error);
  const ok = validateFrames(["data:image/jpeg;base64,AAAA"]);
  assert.equal(ok.error, undefined);
  assert.equal(ok.frames.length, 1);
  assert.equal(ok.frames[0].mimeType, "image/jpeg");
});

test("checkRateLimit allows normal traffic and blocks above limit", () => {
  const testIp = `test-ip-${Date.now()}`;
  for (let i = 0; i < 30; i += 1) {
    assert.equal(checkRateLimit(testIp).allowed, true);
  }
  const blocked = checkRateLimit(testIp);
  assert.equal(blocked.allowed, false);
  assert.ok((blocked.retryAfterSec ?? 0) >= 1);
});
