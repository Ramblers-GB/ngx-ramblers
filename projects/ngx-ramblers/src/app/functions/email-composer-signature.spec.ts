import { markdownWithChosenSignature, markdownWithSignature, signatureForNewEmails, signaturesSavedAs, validEmailSignatures, withSignatureForNewEmails } from "./email-composer-signature";
import { EmailSignature } from "../models/member.model";

describe("markdownWithSignature", () => {
  const signature = "Best regards,\n\nPat Walker\nFootpath Secretary";

  it("leaves the message alone when there is no signature", () => {
    expect(markdownWithSignature("Hello", "  ")).toEqual("Hello");
    expect(markdownWithSignature("Hello", null)).toEqual("Hello");
  });

  it("starts a new message with space to write above the signature", () => {
    expect(markdownWithSignature("", signature)).toEqual(`\n\n${signature}`);
  });

  it("puts the signature above the quoted message in a reply", () => {
    const quoted = "On 19 Dec, Sam wrote:\n\n> Hi Pat";
    expect(markdownWithSignature(`\n\n${quoted}`, signature, quoted)).toEqual(`\n\n${signature}\n\n${quoted}`);
  });

  it("keeps what has been written above the quote in a reply", () => {
    const quoted = "> Hi Pat";
    expect(markdownWithSignature(`Thanks Sam\n\n${quoted}`, signature, quoted)).toEqual(`Thanks Sam\n\n${signature}\n\n${quoted}`);
  });

  it("finds the quote after the editor has rewritten it, and in a reopened draft", () => {
    const edited = "Thanks Sam\n\n> On 19 Dec, Sam wrote:\n>\n> - One";
    const expected = `Thanks Sam\n\n${signature}\n\n> On 19 Dec, Sam wrote:\n>\n> - One`;
    expect(markdownWithSignature(edited, signature, "> On 19 Dec, Sam wrote:\n> \n> -   One")).toEqual(expected);
    expect(markdownWithSignature(edited, signature)).toEqual(expected);
  });

  it("goes above a forwarded message", () => {
    const forwarded = "\\---------- Forwarded message ---------\n\nFrom: Sam";
    expect(markdownWithSignature(`See below\n\n${forwarded}`, signature)).toEqual(`See below\n\n${signature}\n\n${forwarded}`);
  });

  it("adds the signature after the message when there is no quote", () => {
    expect(markdownWithSignature("Thanks Sam\n\n", signature)).toEqual(`Thanks Sam\n\n${signature}`);
  });
});

describe("named signatures", () => {
  const formal: EmailSignature = {id: "formal", name: "Formal", markdown: "Best regards,\n\nPat", addToNewEmails: true};
  const short: EmailSignature = {id: "short", name: "Short", markdown: "Pat", addToNewEmails: false};

  it("picks the signature marked for new emails", () => {
    expect(signatureForNewEmails([short, formal])).toEqual(formal);
    expect(signatureForNewEmails([short])).toBeNull();
    expect(signatureForNewEmails(null)).toBeNull();
  });

  it("marks only one signature for new emails at a time", () => {
    const changed = withSignatureForNewEmails([formal, short], "short", true);
    expect(changed.map(signature => signature.addToNewEmails)).toEqual([false, true]);
    expect(withSignatureForNewEmails(changed, "short", false).map(signature => signature.addToNewEmails)).toEqual([false, false]);
  });

  it("accepts any number of named signatures", () => {
    expect(validEmailSignatures([formal, short])).toEqual([formal, short]);
    expect(validEmailSignatures([])).toEqual([]);
  });

  it("refuses a signature without a name, a repeated id or two marked for new emails", () => {
    expect(validEmailSignatures([{...short, name: "  "}])).toBeNull();
    expect(validEmailSignatures([formal, {...short, id: "formal"}])).toBeNull();
    expect(validEmailSignatures([formal, {...short, addToNewEmails: true}])).toBeNull();
    expect(validEmailSignatures("not a list")).toBeNull();
  });
});

describe("signaturesSavedAs", () => {
  const formal: EmailSignature = {id: "formal", name: "Formal", markdown: "Best regards,\n\nPat", addToNewEmails: true};

  it("keeps the saved original and adds the changes as a new signature", () => {
    const edited = [{...formal, markdown: "Kind regards,\n\nPat"}];
    expect(signaturesSavedAs(edited, [formal], "formal", "new")).toEqual([
      formal,
      {id: "new", name: "Formal (copy)", markdown: "Kind regards,\n\nPat", addToNewEmails: false}
    ]);
  });

  it("keeps a signature that has not been saved yet alongside its copy", () => {
    const unsaved = {...formal, id: "unsaved", addToNewEmails: false};
    expect(signaturesSavedAs([unsaved], [], "unsaved", "new").map(signature => signature.id)).toEqual(["unsaved", "new"]);
  });
});

describe("markdownWithChosenSignature", () => {
  const saved: EmailSignature[] = [
    {id: "formal", name: "Formal", markdown: "Best regards,\n\nPat", addToNewEmails: true},
    {id: "short", name: "Short", markdown: "Pat", addToNewEmails: false}
  ];

  it("swaps the signature already there for the one chosen, keeping what was written", () => {
    expect(markdownWithChosenSignature("Hello\n\nBest regards,\n\nPat", "Cheers", saved)).toEqual("Hello\n\nCheers");
    expect(markdownWithChosenSignature("Hello\n\nBest regards,\n\nPat", "Cheers", [...saved].reverse())).toEqual("Hello\n\nCheers");
  });

  it("swaps the signature above the quoted message", () => {
    const quote = "> On Monday Sam wrote:\n> Hi";
    expect(markdownWithChosenSignature(`\n\nBest regards,\n\nPat\n\n${quote}`, "Cheers", saved, quote)).toEqual(`\n\nCheers\n\n${quote}`);
  });

  it("adds the signature when there is none, or when the one there has been edited", () => {
    expect(markdownWithChosenSignature("Hello", "Cheers", saved)).toEqual("Hello\n\nCheers");
    expect(markdownWithChosenSignature("Hello\n\nBest regards,\n\nPatricia", "Cheers", saved)).toEqual("Hello\n\nBest regards,\n\nPatricia\n\nCheers");
  });
});
