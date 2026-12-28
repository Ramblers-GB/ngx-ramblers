import { Socket } from "net";
import { range } from "es-toolkit/compat";
import { dateTimeNow } from "../shared/dates";
import { delay } from "../shared/delay";
import { MailClientDownloadAllowance } from "./mail-client-imap.model";

const SLICE_BYTES = 64 * 1024;
const PACED_BYTES_PER_SECOND = 256 * 1024;
const ALLOWANCE_REFILL_BYTES_PER_SECOND = 64 * 1024;
export const MAIL_CLIENT_DOWNLOAD_ALLOWANCE_BYTES = 32 * 1024 * 1024;

const allowances = new Map<string, MailClientDownloadAllowance>();
const pace = {nextSliceAt: 0};

export function resetMailClientDownloadPacing(): void {
  allowances.clear();
  pace.nextSliceAt = 0;
}

export function mailClientDownloadWaitMillis(memberId: string, bytes: number, now: number): number {
  const previous = allowances.get(memberId) ?? {remaining: MAIL_CLIENT_DOWNLOAD_ALLOWANCE_BYTES, updatedAt: now};
  const refill = Math.max(0, now - previous.updatedAt) * ALLOWANCE_REFILL_BYTES_PER_SECOND / 1000;
  const available = Math.min(MAIL_CLIENT_DOWNLOAD_ALLOWANCE_BYTES, previous.remaining + refill);
  if (available >= bytes) {
    allowances.set(memberId, {remaining: available - bytes, updatedAt: now});
    return 0;
  } else {
    allowances.set(memberId, {remaining: available, updatedAt: now});
    const sliceAt = Math.max(now, pace.nextSliceAt);
    pace.nextSliceAt = sliceAt + bytes * 1000 / PACED_BYTES_PER_SECOND;
    return Math.ceil(sliceAt - now);
  }
}

export function connectionEnded(socket: Socket): boolean {
  return socket.destroyed === true;
}

export async function sendToMailClient(socket: Socket, content: Buffer): Promise<void> {
  if (!connectionEnded(socket) && socket.write(new Uint8Array(content.buffer, content.byteOffset, content.byteLength)) === false && !connectionEnded(socket)) {
    await new Promise<void>(resolve => {
      const resume = () => {
        socket.off("drain", resume);
        socket.off("close", resume);
        resolve();
      };
      socket.once("drain", resume);
      socket.once("close", resume);
    });
  }
}

export async function sendPacedToMailClient(socket: Socket, memberId: string, contents: Buffer[]): Promise<void> {
  const slices = contents.flatMap(content => range(0, content.length, SLICE_BYTES).map(start => content.subarray(start, start + SLICE_BYTES)));
  await slices.reduce<Promise<void>>(async (previous, slice) => {
    await previous;
    if (!connectionEnded(socket)) {
      const wait = mailClientDownloadWaitMillis(memberId, slice.length, dateTimeNow().toMillis());
      if (wait > 0) {
        await delay(wait);
      }
      await sendToMailClient(socket, slice);
    }
  }, Promise.resolve());
}
