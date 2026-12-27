import expect from "expect";
import { afterEach, describe, it } from "mocha";
import sinon from "sinon";
import { Request, Response } from "express";
import { EMAIL_SIGNATURES_MAX } from "../../../../projects/ngx-ramblers/src/app/models/member.model";
import * as mongooseClient from "../mongoose-client";
import { member } from "../models/member";
import { findById } from "./member";
import { changeMemberEmailSignatures } from "./member-email-signature";

describe("member email signatures", () => {
  const sandbox = sinon.createSandbox();
  const signature = {id: "s1", name: "Usual", markdown: "Pat", addToNewEmails: true};

  afterEach(() => sandbox.restore());

  function response() {
    const json = sandbox.stub();
    const status = sandbox.stub().returns({json});
    return {res: {status, json} as unknown as Response, status, json};
  }

  function selecting(result: object) {
    const query = {select: sandbox.stub(), lean: sandbox.stub(), exec: sandbox.stub().resolves(result)};
    query.select.returns(query);
    query.lean.returns(query);
    return query;
  }

  it("leaves signatures out of member records unless they are asked for", () => {
    expect(member.schema.path("emailSignatures").options.select).toBe(false);
  });

  it("returns signatures only with the signed-in member's own record", async () => {
    const query = selecting({_id: "m1", emailSignatures: [signature]});
    sandbox.stub(member, "findById").returns(query as never);
    const own = response();
    await findById({params: {id: "m1"}, user: {memberId: "m1"}} as unknown as Request, own.res);
    expect(query.select.firstCall.args).toEqual(["+emailSignatures"]);
    expect(own.json.firstCall.args[0].response.emailSignatures).toEqual([signature]);
    query.select.resetHistory();
    await findById({params: {id: "m1"}, query: {}, user: {memberId: "m2"}} as unknown as Request, response().res);
    expect(query.select.called).toBe(false);
  });

  it("saves only to the signed-in member, whatever the request says", async () => {
    sandbox.stub(mongooseClient, "execute").callsFake((work: () => never) => work());
    const update = sandbox.stub(member, "findByIdAndUpdate").returns({select: () => ({lean: async () => ({emailSignatures: [signature]})})} as never);
    const {res, status} = response();
    await changeMemberEmailSignatures({user: {memberId: "m1"}, body: {id: "m2", signatures: [signature]}} as unknown as Request, res);
    expect(update.firstCall.args[0]).toBe("m1");
    expect(status.firstCall.args[0]).toBe(200);
  });

  it("refuses a visitor who is not signed in, and too many signatures", async () => {
    const visitor = response();
    await changeMemberEmailSignatures({body: {signatures: [signature]}} as unknown as Request, visitor.res);
    expect(visitor.status.firstCall.args[0]).toBe(401);
    const tooMany = response();
    const signatures = Array.from({length: EMAIL_SIGNATURES_MAX + 1}, (_, index) => ({...signature, id: `s${index}`, addToNewEmails: false}));
    await changeMemberEmailSignatures({user: {memberId: "m1"}, body: {signatures}} as unknown as Request, tooMany.res);
    expect(tooMany.status.firstCall.args[0]).toBe(400);
  });
});
