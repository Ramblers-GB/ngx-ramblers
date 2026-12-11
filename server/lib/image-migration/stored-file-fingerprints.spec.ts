import expect from "expect";
import {
  contentFingerprint,
  emptyStoredFiles,
  etagFingerprint,
  multipartEtag,
  responseAlreadyStored,
  storedFileCheckFor,
  storedFilesFrom,
  streamFingerprint,
  urlsAlreadyStored
} from "./stored-file-fingerprints";

const HELLO_MD5 = "5d41402abc4b2a76b9719d911017c592";

function streamOf(...parts: string[]): ReadableStream<Uint8Array> {
  return new ReadableStream<Uint8Array>({
    start(controller) {
      parts.forEach(part => controller.enqueue(new TextEncoder().encode(part)));
      controller.close();
    }
  });
}

function storedWith(fingerprints: string[], largeFileSizes: number[] = []) {
  return {fingerprints: new Map(fingerprints.map(fingerprint => [fingerprint, `site-content/${fingerprint}`])), largeFileSizes: new Set(largeFileSizes)};
}

describe("stored file fingerprints", () => {
  it("reads a plain upload's ETag as its MD5 fingerprint", () => {
    expect(etagFingerprint("\"984C7FF086F0058DFBCA104AC894BE2C\"")).toEqual("984c7ff086f0058dfbca104ac894be2c");
  });

  it("does not treat multipart ETags as a fingerprint of the file", () => {
    expect(etagFingerprint("\"984c7ff086f0058dfbca104ac894be2c-3\"")).toBeNull();
    expect(multipartEtag("\"984c7ff086f0058dfbca104ac894be2c-3\"")).toEqual(true);
    expect(etagFingerprint(undefined)).toBeNull();
  });

  it("fingerprints file contents the same way storage does", () => {
    expect(contentFingerprint(new TextEncoder().encode("hello"))).toEqual(HELLO_MD5);
  });

  it("keeps the first stored key for each fingerprint and the sizes of large files", () => {
    const found = storedFilesFrom([
      {Key: "site-content/a.gif", ETag: `"${HELLO_MD5}"`},
      {Key: "carousels/x/a.gif", ETag: `"${HELLO_MD5}"`},
      {Key: "site-content/big.pdf", ETag: `"${HELLO_MD5}-2"`, Size: 7340032}
    ], emptyStoredFiles());
    expect([...found.fingerprints.entries()]).toEqual([[HELLO_MD5, "site-content/a.gif"]]);
    expect([...found.largeFileSizes]).toEqual([7340032]);
  });

  it("fingerprints a download as it streams, without holding it whole", async () => {
    expect(await streamFingerprint(streamOf("he", "llo"))).toEqual(HELLO_MD5);
  });

  it("gives up on a download larger than the limit", async () => {
    expect(await streamFingerprint(streamOf("hello", "hello"), 8)).toBeNull();
  });

  it("recognises a stored file by its contents", async () => {
    expect(await responseAlreadyStored(new Response(streamOf("hello")), storedWith([HELLO_MD5]))).toEqual(true);
    expect(await responseAlreadyStored(new Response(streamOf("other")), storedWith([HELLO_MD5]))).toEqual(false);
  });

  it("recognises a large stored file by its size, without downloading it", async () => {
    const response = new Response(streamOf("x"), {headers: {"content-length": "7340032"}});
    expect(await responseAlreadyStored(response, storedWith([], [7340032]))).toEqual(true);
  });

  it("lists a file over the limit as not stored, without downloading it", async () => {
    const response = new Response(streamOf("hello"), {headers: {"content-length": "30000000"}});
    expect(await responseAlreadyStored(response, storedWith([HELLO_MD5]), 1000)).toEqual(false);
  });

  it("treats a file that cannot be fetched as not stored", async () => {
    expect(await responseAlreadyStored(new Response("missing", {status: 404}), storedWith([HELLO_MD5]))).toEqual(false);
    const failing = storedFileCheckFor(storedWith([HELLO_MD5]), async () => { throw new Error("offline"); });
    expect(await failing("https://www.group.example.org.uk/a.gif")).toEqual(false);
  });

  it("lists only the old-site files already stored on this site", async () => {
    const stored = new Set(["https://www.group.example.org.uk/Books/BookWorm.gif"]);
    const urls = ["https://www.group.example.org.uk/Books/BookWorm.gif", "https://www.group.example.org.uk/Books/Other.jpg"];
    const found = await urlsAlreadyStored(urls, async url => stored.has(url));
    expect([...found]).toEqual(["https://www.group.example.org.uk/Books/BookWorm.gif"]);
  });
});
