import expect from "expect";
import { describe, it } from "mocha";
import AdmZip from "adm-zip";
import { attachmentExtensionFromUrl, brevoCanFetchAttachment, campaignAttachmentsToSend, storedAttachmentKeyFromUrl, zippedAttachments } from "./campaign-attachment";
import { zipEntryNames } from "../../../../projects/ngx-ramblers/src/app/functions/email-attachment-names";
import { meetingRoomFromAttachmentUrl } from "../../calendar/calendar-controllers";

describe("campaign attachment URLs", () => {

  it("reads the extension from the last path segment", () => {
    expect(attachmentExtensionFromUrl("https://www.example.co.uk/api/calendar/meeting/ngx-room.ics")).toEqual("ics");
    expect(attachmentExtensionFromUrl("https://www.example.co.uk/api/aws/s3/email-attachments/file.pdf")).toEqual("pdf");
  });

  it("treats a calendar meeting URL with no extension as having none", () => {
    expect(attachmentExtensionFromUrl("http://localhost:4200/api/calendar/meeting/ngx-4lrfx7-caqrtx-3ahfr6")).toEqual("");
  });

  it("extracts the meeting room from a calendar attachment URL", () => {
    expect(meetingRoomFromAttachmentUrl("http://localhost:4200/api/calendar/meeting/ngx-4lrfx7-caqrtx-3ahfr6"))
      .toEqual("ngx-4lrfx7-caqrtx-3ahfr6");
    expect(meetingRoomFromAttachmentUrl("https://www.example.co.uk/api/calendar/meeting/ngx-room.ics"))
      .toEqual("ngx-room");
  });

  it("returns null when the URL is not a meeting calendar", () => {
    expect(meetingRoomFromAttachmentUrl("https://www.example.co.uk/api/aws/s3/email-attachments/notes.pdf")).toEqual(null);
  });

});

describe("campaign attachments", () => {

  it("reads the stored file key from an email attachment URL", () => {
    expect(storedAttachmentKeyFromUrl("https://group.example.org.uk/api/aws/s3/email-attachments/abc.pdf")).toEqual("email-attachments/abc.pdf");
    expect(storedAttachmentKeyFromUrl("https://group.example.org.uk//api/aws/s3/email-attachments/abc%20def.pdf")).toEqual("email-attachments/abc def.pdf");
  });

  it("reads the stored file key from a forwarded inbox attachment URL", () => {
    expect(storedAttachmentKeyFromUrl("https://group.example.org.uk/api/aws/s3/inbox-attachments/minutes.pdf")).toEqual("inbox-attachments/minutes.pdf");
  });

  it("lets the mail platform fetch only public files it supports", () => {
    expect(brevoCanFetchAttachment("https://elsewhere.example.org/notes.pdf")).toEqual(true);
    expect(brevoCanFetchAttachment("https://elsewhere.example.org/notes.exe")).toEqual(false);
    expect(brevoCanFetchAttachment("http://localhost:5001/api/aws/s3/site-content/notes.pdf")).toEqual(false);
  });

  it("refuses files outside email attachments", () => {
    expect(storedAttachmentKeyFromUrl("https://group.example.org.uk/api/aws/s3/committee-files/minutes.pdf")).toEqual(null);
    expect(storedAttachmentKeyFromUrl("https://group.example.org.uk/api/aws/s3/email-attachments/../committee-files/minutes.pdf")).toEqual(null);
    expect(storedAttachmentKeyFromUrl("https://elsewhere.example.org/notes.pdf")).toEqual(null);
  });

  it("sends every attachment, falling back to the single attachment URL from older apps", () => {
    const attachments = [
      {name: "Programme.pdf", url: "https://group.example.org.uk/api/aws/s3/email-attachments/a.pdf"},
      {name: "Map.jpg", url: "https://group.example.org.uk/api/aws/s3/email-attachments/b.jpg"}
    ];
    expect(campaignAttachmentsToSend(attachments, attachments[0].url)).toEqual(attachments);
    expect(campaignAttachmentsToSend([], attachments[0].url)).toEqual([{name: "a.pdf", url: attachments[0].url}]);
    expect(campaignAttachmentsToSend(undefined, undefined)).toEqual([]);
  });

  it("zips several attachments under their own names, numbering repeated names", () => {
    const zip = new AdmZip(zippedAttachments([
      {name: "Programme.pdf", content: Buffer.from("one")},
      {name: "Map.jpg", content: Buffer.from("two")},
      {name: "Programme.pdf", content: Buffer.from("three")}
    ]));
    expect(zip.getEntries().map(entry => entry.entryName).sort()).toEqual(["Map.jpg", "Programme (2).pdf", "Programme.pdf"]);
    expect(zip.readAsText("Map.jpg")).toEqual("two");
  });

  it("never gives two files in the zip the same name, even when a numbered name is already taken", () => {
    expect(zipEntryNames(["report.pdf", "report.pdf", "report (2).pdf"])).toEqual(["report.pdf", "report (2).pdf", "report (2) (2).pdf"]);
    const zip = new AdmZip(zippedAttachments(["report.pdf", "report.pdf", "report (2).pdf"].map((name, index) => ({name, content: Buffer.from(String(index))}))));
    expect(zip.getEntries().length).toEqual(3);
  });

});
