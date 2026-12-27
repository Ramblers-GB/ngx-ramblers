import expect from "expect";
import http, { Server } from "http";
import { afterEach, describe, it } from "mocha";
import { AddressInfo } from "net";
import { once } from "events";
import { Readable } from "stream";
import { abortSignalForResponse, streamToResponse } from "./s3-object-stream";

describe("s3-object-stream", () => {
  const servers: Server[] = [];

  async function serve(handler: http.RequestListener): Promise<number> {
    const server = http.createServer(handler);
    servers.push(server);
    server.listen(0, "127.0.0.1");
    await once(server, "listening");
    return (server.address() as AddressInfo).port;
  }

  function endlessBody(): Readable {
    return new Readable({read() { this.push(Buffer.alloc(64 * 1024)); }});
  }

  afterEach(() => servers.splice(0).forEach(server => {
    server.closeAllConnections();
    server.close();
  }));

  it("sends the whole object to a client that stays connected", async () => {
    const port = await serve((_req, res) => streamToResponse(Readable.from([Buffer.from("whole "), Buffer.from("file")]), res as any, {"Content-Type": "text/plain"}));
    const response = await fetch(`http://127.0.0.1:${port}`);
    expect(await response.text()).toEqual("whole file");
  });

  it("releases the storage connection when the client leaves part way through", async () => {
    const body = endlessBody();
    const port = await serve((_req, res) => streamToResponse(body, res as any, {}).catch(() => res.destroy()));
    const closed = once(body, "close").catch(() => null);
    const request = http.get({port, host: "127.0.0.1"}, response => response.once("data", () => request.destroy()));
    request.on("error", () => null);
    await closed;
    expect(body.destroyed).toEqual(true);
  });

  it("gives up a waiting storage request when the client has already gone", async () => {
    const body = endlessBody();
    const outcome = new Promise<boolean>(resolve => {
      serve(async (_req, res) => {
        const signal = abortSignalForResponse(res as any);
        await once(signal, "abort");
        await streamToResponse(body, res as any, {});
        resolve(signal.aborted && body.destroyed);
      }).then(port => {
        const request = http.get({port, host: "127.0.0.1"});
        request.on("error", () => null);
        setTimeout(() => request.destroy(), 50);
      });
    });
    expect(await outcome).toEqual(true);
  });
});
