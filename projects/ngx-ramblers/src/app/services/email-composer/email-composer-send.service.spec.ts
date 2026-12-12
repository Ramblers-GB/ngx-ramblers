import { TestBed } from "@angular/core/testing";
import { HttpClient, HttpErrorResponse } from "@angular/common/http";
import { of, Subject, throwError } from "rxjs";
import { LoggerTestingModule } from "ngx-logger/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EmailComposerSendService } from "./email-composer-send.service";
import { WebSocketClientService } from "../websockets/websocket-client.service";
import { AuthService } from "../../auth/auth.service";
import { BatchSendProgress, BatchSendProgressEvent, BatchSendStatus } from "../../models/email-composer.model";
import { EventType } from "../../models/websocket.model";

describe("email composer progress events", () => {
  const running: BatchSendProgress = {jobId: "example-job", status: BatchSendStatus.RUNNING, totalRecipients: 8000, sentCount: 5, failedCount: 0, skippedCount: 0, startedAt: 1, entries: []};
  const completed: BatchSendProgress = {...running, status: BatchSendStatus.COMPLETED, sentCount: 8000};

  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.useRealTimers();
  });

  function setup() {
    const messages = new Subject<BatchSendProgressEvent>();
    const opened = new Subject<void>();
    const sendMessage = vi.fn();
    const post = vi.fn();
    const get = vi.fn();
    TestBed.configureTestingModule({
      imports: [LoggerTestingModule],
      providers: [
        {provide: HttpClient, useValue: {post, get}},
        {provide: AuthService, useValue: {authToken: () => "example-token", tokenExpired: () => false}},
        {provide: WebSocketClientService, useValue: {receiveMessages: () => messages, connectionOpened: () => opened, sendMessage}}
      ]
    });
    return {messages, opened, sendMessage, post, get, service: TestBed.inject(EmailComposerSendService)};
  }

  it("resubscribes to the existing job on reconnect and never starts another send", () => {
    const {messages, opened, sendMessage, post, service} = setup();
    const received: number[] = [];
    const subscription = service.batchEvents("example-job").subscribe(progress => received.push(progress.sentCount));
    messages.next({jobId: "other-job", snapshot: true, progress: running});
    expect(received).toEqual([]);
    messages.next({jobId: "example-job", snapshot: true, progress: running});
    opened.next();
    messages.next({jobId: "example-job", snapshot: true, progress: {...running, sentCount: 9}});
    expect(received).toEqual([5, 9]);
    expect(sendMessage).toHaveBeenCalledTimes(2);
    expect(sendMessage).toHaveBeenLastCalledWith(EventType.BATCH_SEND_PROGRESS, {jobId: "example-job"}, "example-token");
    expect(post).not.toHaveBeenCalled();
    subscription.unsubscribe();
    expect(sendMessage).toHaveBeenLastCalledWith(EventType.BATCH_SEND_PROGRESS, {jobId: "example-job", unsubscribe: true}, "example-token");
  });

  it("checks the server directly and reports completion when no live progress arrives", async () => {
    const {get, post, service} = setup();
    get.mockReturnValue(of({response: completed}));
    const received: BatchSendStatus[] = [];
    const subscription = service.batchEvents("example-job").subscribe(progress => received.push(progress.status));
    await vi.advanceTimersByTimeAsync(4999);
    expect(get).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(get).toHaveBeenCalledWith("api/mail/transactional/batch/example-job");
    expect(received).toEqual([BatchSendStatus.COMPLETED]);
    expect(post).not.toHaveBeenCalled();
    subscription.unsubscribe();
    await vi.advanceTimersByTimeAsync(20000);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it("leaves the server alone while live progress keeps arriving", async () => {
    const {messages, get, service} = setup();
    const subscription = service.batchEvents("example-job").subscribe();
    await vi.advanceTimersByTimeAsync(4000);
    messages.next({jobId: "example-job", snapshot: true, progress: running});
    await vi.advanceTimersByTimeAsync(4000);
    messages.next({jobId: "example-job", snapshot: false, progress: {...running, sentCount: 6}});
    await vi.advanceTimersByTimeAsync(4000);
    expect(get).not.toHaveBeenCalled();
    subscription.unsubscribe();
  });

  it("ignores a direct check that live progress has overtaken", async () => {
    const {messages, get, service} = setup();
    const reply = new Subject<{response: BatchSendProgress}>();
    get.mockReturnValue(reply);
    const received: number[] = [];
    const subscription = service.batchEvents("example-job").subscribe(progress => received.push(progress.sentCount));
    await vi.advanceTimersByTimeAsync(5000);
    messages.next({jobId: "example-job", snapshot: true, progress: {...running, sentCount: 9}});
    reply.next({response: running});
    await vi.advanceTimersByTimeAsync(0);
    expect(received).toEqual([9]);
    subscription.unsubscribe();
  });

  it("keeps checking after a temporary failure and stops when the send can no longer be found", async () => {
    const {get, service} = setup();
    get.mockReturnValueOnce(throwError(() => new HttpErrorResponse({status: 503})))
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({status: 404})));
    const failed = vi.fn();
    service.batchEvents("example-job").subscribe({error: failed});
    await vi.advanceTimersByTimeAsync(5000);
    expect(failed).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(5000);
    expect(failed).toHaveBeenCalledWith(expect.objectContaining({status: 404}));
    await vi.advanceTimersByTimeAsync(20000);
    expect(get).toHaveBeenCalledTimes(2);
  });
});
