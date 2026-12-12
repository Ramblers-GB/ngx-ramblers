import expect from "expect";
import express from "express";
import http from "http";
import { AddressInfo } from "net";
import { afterEach, beforeEach, describe, it } from "mocha";
import { strictTransportSecurity } from "./strict-transport-security";

describe("strict transport security", () => {
  const app = express();
  app.set("trust proxy", 1);
  app.use(strictTransportSecurity);
  app.get("/", (_req, res) => {
    res.send("ok");
  });
  const server = http.createServer(app);

  beforeEach(done => {
    server.listen(0, "127.0.0.1", done);
  });

  afterEach(done => {
    server.close(() => done());
  });

  async function headerFor(forwardedProtocol: string): Promise<string | null> {
    const response = await fetch(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`, {
      headers: {"x-forwarded-proto": forwardedProtocol, connection: "close"}
    });
    return response.headers.get("strict-transport-security");
  }

  it("tells browsers to stay on https for this host only when the visitor arrived over https", async () => {
    expect(await headerFor("https")).toEqual("max-age=15552000");
  });

  it("sends nothing over plain http, so local development is unaffected", async () => {
    expect(await headerFor("http")).toBeNull();
  });
});
