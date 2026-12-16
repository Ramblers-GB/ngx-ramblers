import {campaignAttachmentFileName, campaignAttachmentSentName, campaignAttachmentsZipFileName, campaignAttachmentZipEntryNames} from "./email-attachment-names";

describe("email attachment names", () => {
  it("keeps the original name of a campaign attachment, with spaces and punctuation as hyphens", () => {
    expect(campaignAttachmentFileName("Walks Programme Jan – Mar 2027.pdf")).toEqual("Walks-Programme-Jan-Mar-2027.pdf");
    expect(campaignAttachmentFileName("Minutes (draft).DOCX")).toEqual("Minutes-(draft).docx");
  });

  it("adds the stored file's extension when the name has none", () => {
    expect(campaignAttachmentFileName("Committee meeting", "ics")).toEqual("Committee-meeting.ics");
  });

  it("takes the file type from the stored file, so dots in a name are not mistaken for one", () => {
    expect(campaignAttachmentFileName("Scan 12.03.2027", "pdf")).toEqual("Scan-12.03.2027.pdf");
    expect(campaignAttachmentFileName("St. Albans walk", "pdf")).toEqual("St.-Albans-walk.pdf");
    expect(campaignAttachmentFileName("Letter to Mr.Smith", "pdf")).toEqual("Letter-to-Mr.Smith.pdf");
    expect(campaignAttachmentFileName("Minutes.pdf", "pdf")).toEqual("Minutes.pdf");
  });

  it("lists the names the files have inside the zip", () => {
    expect(campaignAttachmentZipEntryNames([
      {name: "Walks Programme.pdf", url: "/api/aws/s3/email-attachments/a.pdf"},
      {name: "Walks Programme.pdf", url: "/api/aws/s3/email-attachments/b.pdf"},
      {name: "Map", url: "/api/aws/s3/email-attachments/c.jpg"}
    ])).toEqual(["Walks-Programme.pdf", "Walks-Programme (2).pdf", "Map.jpg"]);
  });

  it("names a zip of several attachments after the subject", () => {
    expect(campaignAttachmentsZipFileName("Walks Programme: Spring 2027")).toEqual("Walks-Programme-Spring-2027.zip");
    expect(campaignAttachmentsZipFileName("")).toEqual("Attachments.zip");
  });

  it("gives the name a campaign attachment is sent under", () => {
    expect(campaignAttachmentSentName([], "Subject")).toBeNull();
    expect(campaignAttachmentSentName([{name: "Programme", url: "/api/aws/s3/email-attachments/a.pdf"}], "Subject")).toEqual("Programme.pdf");
    expect(campaignAttachmentSentName([{name: "Committee meeting", url: "/api/calendar/meeting/ngx-room"}], "Subject")).toEqual("Committee-meeting.ics");
    expect(campaignAttachmentSentName([{name: "Programme.pdf", url: "https://group.example.org.uk/api/aws/s3/email-attachments/a.pdf"}], "Subject")).toEqual("Programme.pdf");
    expect(campaignAttachmentSentName([
      {name: "Programme.pdf", url: "https://group.example.org.uk/api/aws/s3/email-attachments/a.pdf"},
      {name: "Map.jpg", url: "https://group.example.org.uk/api/aws/s3/email-attachments/b.jpg"}
    ], "Spring walks")).toEqual("Spring-walks.zip");
  });
});
