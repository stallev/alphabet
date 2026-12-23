import { describe, expect, it } from "vitest";

import { serializeJsonLd } from "./json-ld";

describe("serializeJsonLd", () => {
  it("serializes plain data as JSON", () => {
    expect(serializeJsonLd({ "@type": "WebSite", name: "Circle" })).toBe(
      '{"@type":"WebSite","name":"Circle"}',
    );
  });

  it("escapes angle brackets so script markup cannot break out", () => {
    const serialized = serializeJsonLd({ name: "</script><script>alert(1)" });

    expect(serialized).not.toContain("</script>");
    expect(serialized).toContain("\\u003c/script>");
  });
});
