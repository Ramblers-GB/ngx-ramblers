import expect from "expect";
import { EventEmitter } from "events";
import { Socket } from "net";
import { afterEach, beforeEach, describe, it } from "mocha";
import { MAIL_CLIENT_DOWNLOAD_ALLOWANCE_BYTES, mailClientDownloadWaitMillis, resetMailClientDownloadPacing, sendPacedToMailClient, sendToMailClient } from "./mail-client-imap-send";

const kilobyte = 1024;

describe("sending mail to mail programs", () => {
  beforeEach(resetMailClientDownloadPacing);
  afterEach(resetMailClientDownloadPacing);

  it("sends everyday mail straight away", () => {
    expect(mailClientDownloadWaitMillis("member-1", 12 * 1024 * kilobyte, 1000)).toBe(0);
    expect(mailClientDownloadWaitMillis("member-1", 12 * 1024 * kilobyte, 1000)).toBe(0);
  });

  it("spaces out a very large download once the allowance is used, without slowing anyone else", () => {
    mailClientDownloadWaitMillis("member-1", MAIL_CLIENT_DOWNLOAD_ALLOWANCE_BYTES, 1000);
    expect(mailClientDownloadWaitMillis("member-1", 64 * kilobyte, 1000)).toBe(0);
    expect(mailClientDownloadWaitMillis("member-1", 64 * kilobyte, 1000)).toBe(250);
    expect(mailClientDownloadWaitMillis("member-2", 64 * kilobyte, 1000)).toBe(0);
  });

  it("shares one steady rate between several very large downloads", () => {
    mailClientDownloadWaitMillis("member-1", MAIL_CLIENT_DOWNLOAD_ALLOWANCE_BYTES, 1000);
    mailClientDownloadWaitMillis("member-2", MAIL_CLIENT_DOWNLOAD_ALLOWANCE_BYTES, 1000);
    expect(["member-1", "member-2", "member-1", "member-2"].map(memberId => mailClientDownloadWaitMillis(memberId, 64 * kilobyte, 1000))).toEqual([0, 250, 500, 750]);
  });

  it("restores the allowance after a quiet spell", () => {
    mailClientDownloadWaitMillis("member-1", MAIL_CLIENT_DOWNLOAD_ALLOWANCE_BYTES, 1000);
    const later = 1000 + 10 * 60 * 1000;
    expect(mailClientDownloadWaitMillis("member-1", MAIL_CLIENT_DOWNLOAD_ALLOWANCE_BYTES, later)).toBe(0);
  });

  it("waits for a slow connection to catch up before sending more", async () => {
    const socket = Object.assign(new EventEmitter(), {destroyed: false, write: () => false});
    const progress = {finished: false};
    const sending = sendToMailClient(socket as unknown as Socket, Buffer.from("mail")).then(() => progress.finished = true);
    await new Promise(resolve => setImmediate(resolve));
    expect(progress.finished).toBe(false);
    socket.emit("drain");
    await sending;
    expect(socket.listenerCount("close")).toBe(0);
  });

  it("gives up when a slow connection closes", async () => {
    const socket = Object.assign(new EventEmitter(), {destroyed: false, write: () => false});
    const sending = sendToMailClient(socket as unknown as Socket, Buffer.from("mail"));
    socket.emit("close");
    await sending;
    expect(socket.listenerCount("drain")).toBe(0);
  });

  it("sends every byte in order", async () => {
    const received: Buffer[] = [];
    const socket = Object.assign(new EventEmitter(), {destroyed: false, write: (content: Uint8Array) => {
      received.push(Buffer.from(content));
      return true;
    }});
    const contents = [Buffer.from("start"), Buffer.alloc(200 * kilobyte, "x"), Buffer.from("end")];
    await sendPacedToMailClient(socket as unknown as Socket, "member-1", contents);
    expect(received.map(content => content.toString("latin1")).join("")).toBe(contents.map(content => content.toString("latin1")).join(""));
    expect(Math.max(...received.map(content => content.length))).toBe(64 * kilobyte);
  });
});
