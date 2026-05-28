import { describe, expect, it } from "vitest";
import { buildApp } from "../../src/app";

async function createTestApp() {
  const app = await buildApp();
  await app.ready();
  return app;
}

describe("health routes", () => {
  it("returns service health", async () => {
    const app = await createTestApp();

    const response = await app.inject({
      method: "GET",
      url: "/health"
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toMatchObject({ ok: true, service: "ai-slack-workflow-agent" });

    await app.close();
  });
});
