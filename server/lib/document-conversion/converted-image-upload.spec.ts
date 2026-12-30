import expect from "expect";
import { afterEach, describe, it } from "mocha";
import sinon from "sinon";
import { RootFolder } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import * as awsControllers from "../aws/aws-controllers";
import { convertedImageUploader } from "./converted-image-upload";

describe("convertedImageUploader", () => {
  const sandbox = sinon.createSandbox();
  const image = {name: "photo", buffer: Buffer.from("photo"), width: 10, height: 10} as any;
  const target = {client: {}, bucket: "example-review-site"} as any;

  afterEach(() => sandbox.restore());

  it("saves to the chosen folder and storage, with the same name each time", async () => {
    const save = sandbox.stub(awsControllers, "putBufferDirect").resolves({information: "saved"} as any);
    const uploader = convertedImageUploader(RootFolder.siteContent, target);
    const address = await uploader(image);
    expect(address).toMatch(/^site-content\/converted-images\/[0-9a-f]{32}\.png$/);
    expect(await uploader(image)).toBe(address);
    expect(save.firstCall.args[0]).toBe("site-content/converted-images");
    expect(save.firstCall.args[4]).toBe(target);
  });

  it("reports a photo that cannot be saved", async () => {
    sandbox.stub(awsControllers, "putBufferDirect").resolves({error: "no access"} as any);
    const messages: string[] = [];
    expect(await convertedImageUploader(RootFolder.committeeFiles, target, message => messages.push(message))(image)).toBeNull();
    expect(messages).toEqual(["Could not save a photo from the document: no access"]);
  });
});
