import { expect, it, vi } from "vitest";
import { draftCustomerUpdate } from "../src/lib/drafts";

it("sends only status and language to the model with storage disabled", async () => {
  const send = vi.fn<typeof fetch>(async (_url, request) => {
    const body = JSON.parse(String(request?.body));
    expect(JSON.parse(body.input)).toEqual({ status: "In repair", language: "Khmer" });
    expect(body.store).toBe(false);
    expect(body.tools).toBeUndefined();
    return Response.json({ output: [{ type: "message", content: [{ type: "output_text", text: "Draft text" }] }] });
  });
  const input = { status: "In repair", language: "Khmer" as const, contact: "synthetic@example.test", token: "synthetic" };
  expect(await draftCustomerUpdate(input, { key: "test", model: "test-model" }, send)).toBe("Draft text");
});

it("reports a provider failure so the staff form can still be used manually", async () => {
  const send = vi.fn(async () => new Response("", { status: 503 }));
  await expect(draftCustomerUpdate({ status: "Received", language: "English" }, { key: "test", model: "test-model" }, send)).resolves.toBeNull();
});
