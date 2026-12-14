import {
  emailHeadersNearTop,
  emailHeadersToApply,
  extractLeadingTitle,
  formattedPasteMarkdown,
  placeForwardedIntroMarkdown,
  planTitledIntroPaste,
  shouldRunIntroSmartPaste,
  subjectNeedsPersonalising,
  subjectStillDefault,
  subjectTextFromPaste
} from "./email-composer-intro-paste";

describe("email-composer-intro-paste", () => {
  it("preserves Markdown tables, quotes and automatic links for formatted paste", () => {
    const markdown = "| Page | Link |\n| --- | --- |\n| Guide | <https://group.example.org.uk/guide> |\n\n> A quoted note";
    expect(formattedPasteMarkdown(markdown)).toBe(markdown);
  });

  it("keeps HTML source literal when formatted paste is chosen", () => {
    expect(formattedPasteMarkdown("<div>Example</div>")).toContain("&lt;div&gt;");
  });

  describe("emailHeadersToApply", () => {
    const received = "From: Alex Reed <alex.reed@example.com>\nSent: 14 December 2026 15:06\nTo: Casey Green <casey.green@example.com>\nSubject: Re: Weekend plans\n\nAny update?";
    const draft = "To: Alex Reed <alex.reed@example.com>\nSubject: Weekend plans\n\nHi Alex";

    it("uses the headers of a draft or a received email in a blank email", () => {
      expect(emailHeadersToApply(draft, false, false).subject).toBe("Weekend plans");
      expect(emailHeadersToApply(received, false, false).to).toEqual([{name: "Casey Green", email: "casey.green@example.com"}]);
    });

    it("leaves headers alone once something has been written", () => {
      expect(emailHeadersToApply(draft, true, false)).toBeNull();
      expect(emailHeadersToApply(received, true, false)).toBeNull();
    });

    it("never lets a received email replace chosen recipients, but a draft still can", () => {
      expect(emailHeadersToApply(received, false, true)).toBeNull();
      expect(emailHeadersToApply(draft, false, true).to).toEqual([{name: "Alex Reed", email: "alex.reed@example.com"}]);
    });

    it("treats a reply written above a quoted email as content, dated or not", () => {
      expect(emailHeadersNearTop(`Yes, this is working now.\n\n---\n\n${received}`)).toBe(false);
      expect(emailHeadersNearTop(`Hello Alex,\n\nYes, this is working now.\n\n${draft}`)).toBe(false);
    });

    it("keeps a quoted reply as content even when it has no date and no greeting", () => {
      const reply = "Thanks, that works for me.\n\n> From: Casey <casey@example.com>\n> To: Alex Reed <alex.reed@example.com>\n> Subject: A walk\n\n> Are you joining us?";
      expect(emailHeadersNearTop(reply)).toBe(false);
      expect(emailHeadersToApply(reply, false, true)).toBeNull();
      expect(emailHeadersToApply(reply, false, false)).toBeNull();
    });

    it("keeps headers quoted in the copied HTML as content", () => {
      const text = "Thanks, that works for me.\n\nFrom: Casey <casey@example.com>\nTo: Alex Reed <alex.reed@example.com>\nSubject: A walk\n\nAre you joining us?";
      const html = "<p>Thanks, that works for me.</p><blockquote><p>From: Casey &lt;casey@example.com&gt;<br>To: Alex Reed &lt;alex.reed@example.com&gt;<br>Subject: A walk</p><p>Are you joining us?</p></blockquote>";
      expect(emailHeadersToApply(text, false, false, html)).toBeNull();
      expect(emailHeadersToApply(draft, false, false, "<p>To: Alex Reed</p><blockquote><p>An old note</p></blockquote>").subject).toBe("Weekend plans");
    });

    it("keeps headers quoted in the copied HTML as content when their labels are bold", () => {
      const text = "Thanks, that works for me.\n\nFrom: Casey <casey@example.com>\nTo: Alex Reed <alex.reed@example.com>\nSubject: A walk\n\nAre you joining us?";
      const html = "<p>Thanks, that works for me.</p><blockquote><p><strong>From:</strong> Casey &lt;casey@example.com&gt;<br><b>To:</b>&nbsp;Alex Reed &lt;alex.reed@example.com&gt;<br><span><strong>Subject:</strong> A walk</span></p><p>Are you joining us?</p></blockquote>";
      expect(emailHeadersToApply(text, false, false, html)).toBeNull();
    });

    it("still skips planning notes above a draft's headers", () => {
      expect(emailHeadersNearTop(`Notes about this draft.\n\n${draft}`)).toBe(true);
    });
  });

  describe("extractLeadingTitle", () => {
    it("reads a leading H1 or H2 as the title", () => {
      expect(extractLeadingTitle("## Background\n\nBody text")).toEqual({
        title: "Background",
        body: "Body text"
      });
      expect(extractLeadingTitle("# Hello\n\nWorld")).toEqual({
        title: "Hello",
        body: "World"
      });
    });

    it("ignores deeper headings and plain text", () => {
      expect(extractLeadingTitle("### Not a title\n\nBody")).toBeNull();
      expect(extractLeadingTitle("To: someone@example.com\n\nHi")).toBeNull();
    });

    it("decodes entities in a markdown heading so the subject is plain text", () => {
      expect(extractLeadingTitle("# Ciaran's Q&amp;A document (25 Aug)\n\nPrep notes")).toEqual({
        title: "Ciaran's Q&A document (25 Aug)",
        body: "Prep notes"
      });
    });

    it("reads a leading HTML H1 as the title", () => {
      expect(extractLeadingTitle(
        "Ciaran's Q&A document (25 Aug)\n\nPrep notes",
        "<h1>Ciaran's Q&amp;A document (25 Aug)</h1><p>Prep notes</p>"
      )).toEqual({
        title: "Ciaran's Q&A document (25 Aug)",
        body: "Prep notes"
      });
    });

    it("uses a unique H2 as the title when every heading below it is H3 or deeper", () => {
      const markdown = [
        "## Ciaran's Q&A document (25 Aug) and meeting prep for Wednesday 26th",
        "",
        "### Background",
        "",
        "Notes on the call.",
        "",
        "### Agenda",
        "",
        "Walk through the document."
      ].join("\n");
      expect(extractLeadingTitle(markdown)).toEqual({
        title: "Ciaran's Q&A document (25 Aug) and meeting prep for Wednesday 26th",
        body: [
          "### Background",
          "",
          "Notes on the call.",
          "",
          "### Agenda",
          "",
          "Walk through the document."
        ].join("\n")
      });
    });

    it("does not pick a title when several headings share the top level", () => {
      expect(extractLeadingTitle("## One\n\n## Two\n\n### Detail")).toBeNull();
    });

    it("ignores a heading that only appears inside a code fence", () => {
      expect(extractLeadingTitle("```\n## Not a title\n```\n\nBody")).toBeNull();
    });

    it("keeps a unique H2 in the body when it is not the first content", () => {
      const markdown = "A short intro.\n\n## Meeting prep\n\n### Agenda\n\nItem one.";
      expect(extractLeadingTitle(markdown)).toEqual({
        title: "Meeting prep",
        body: markdown
      });
    });

    it("uses a unique HTML H2 when the rest of the headings are H3", () => {
      expect(extractLeadingTitle(
        "Meeting prep\n\nAgenda\n\nItem one.",
        "<h2>Meeting prep</h2><h3>Agenda</h3><p>Item one.</p>"
      )).toEqual({
        title: "Meeting prep",
        body: "Agenda\n\nItem one."
      });
    });
  });

  describe("subjectTextFromPaste", () => {
    it("strips markdown heading markers and decoded entities from a subject paste", () => {
      expect(subjectTextFromPaste("# Ciaran's Q&amp;A document (25 Aug) and meeting prep for Wednesday 26th"))
        .toBe("Ciaran's Q&A document (25 Aug) and meeting prep for Wednesday 26th");
    });

    it("uses an HTML heading when the clipboard has rich text", () => {
      expect(subjectTextFromPaste(
        "Ciaran's Q&A document (25 Aug)",
        "<h1>Ciaran's Q&amp;A document (25 Aug)</h1>"
      )).toBe("Ciaran's Q&A document (25 Aug)");
    });

    it("leaves ordinary subject text unchanged", () => {
      expect(subjectTextFromPaste("Walk details for Saturday")).toBe("Walk details for Saturday");
    });
  });

  describe("shouldRunIntroSmartPaste", () => {
    it("only runs for unbranded non-reply compositions", () => {
      expect(shouldRunIntroSmartPaste(true, false)).toBe(true);
      expect(shouldRunIntroSmartPaste(true, true)).toBe(false);
      expect(shouldRunIntroSmartPaste(false, false)).toBe(false);
      expect(shouldRunIntroSmartPaste(false, true)).toBe(false);
    });
  });

  describe("subjectStillDefault", () => {
    it("is true when the subject is empty or still the configuration default", () => {
      expect(subjectStillDefault("", "Newsletter")).toBe(true);
      expect(subjectStillDefault("   ", "Newsletter")).toBe(true);
      expect(subjectStillDefault("Newsletter", "Newsletter")).toBe(true);
      expect(subjectStillDefault(" Newsletter ", "Newsletter")).toBe(true);
    });

    it("is false when the subject has been personalised", () => {
      expect(subjectStillDefault("Re: Walk details", "Newsletter")).toBe(false);
    });

    it("recognises an exact generated subject without treating custom text as automatic", () => {
      const generated = ["What's new in NGX: 20 July to 20 August 2026"];
      expect(subjectStillDefault(generated[0], "Newsletter", generated)).toBe(true);
      expect(subjectStillDefault("Committee news", "Newsletter", generated)).toBe(false);
    });
  });

  describe("subjectNeedsPersonalising", () => {
    it("leaves empty subjects to the required-subject warning", () => {
      expect(subjectNeedsPersonalising("", "Newsletter", true)).toBe(false);
      expect(subjectNeedsPersonalising("  ", "Newsletter", true)).toBe(false);
    });
    it("does not block continue when the subject is the prepared newsletter heading", () => {
      expect(subjectNeedsPersonalising(
        "Walks and socials for the next quarter",
        "Walks and socials for the next quarter",
        true,
        ["Walks and socials for the next quarter"]
      )).toBe(false);
    });

    it("still asks for an edit when the subject is the email type's placeholder", () => {
      expect(subjectNeedsPersonalising("Walks and socials for the next quarter", "Walks and socials for the next quarter", true)).toBe(true);
    });

    it("does not ask when the email type is not a placeholder subject", () => {
      expect(subjectNeedsPersonalising("Walks and socials for the next quarter", "Walks and socials for the next quarter", false)).toBe(false);
    });
  });

  describe("planTitledIntroPaste", () => {
    const titled = { title: "Background", body: "Full doc body" };

    it("sets the subject and body when the subject is empty", () => {
      expect(planTitledIntroPaste("## Background\n\nFull doc body", titled, "", "Newsletter", false)).toEqual({
        apply: true,
        subject: "Background",
        body: "Full doc body"
      });
    });

    it("overwrites a subject that is still the default for the selected email configuration", () => {
      expect(planTitledIntroPaste("## Background\n\nFull doc body", titled, "Newsletter", "Newsletter", false)).toEqual({
        apply: true,
        subject: "Background",
        body: "Full doc body"
      });
    });

    it("keeps a personalised subject and leaves the heading in the body", () => {
      expect(planTitledIntroPaste("## Background\n\nFull doc body", titled, "Re: Walk details", "Newsletter", false)).toEqual({
        apply: true,
        subject: null,
        body: "## Background\n\nFull doc body"
      });
    });

    it("does not replace when the editor already has content", () => {
      expect(planTitledIntroPaste("## Background\n\nFull doc body", titled, "Re: Walk details", "Newsletter", true)).toEqual({
        apply: false
      });
    });
  });

  describe("placeForwardedIntroMarkdown", () => {
    const forwarded = "\n\n---\n\nTo: a@b.com\n\n---\n\nHi there";
    const quote = "\n\nOn Fri, Tom wrote:\n> Hello";

    it("uses the forwarded block alone when the intro is empty", () => {
      expect(placeForwardedIntroMarkdown("", forwarded, false)).toBe(forwarded);
      expect(placeForwardedIntroMarkdown("   ", forwarded, true)).toBe(forwarded);
    });

    it("places the paste above existing draft content when preferred", () => {
      expect(placeForwardedIntroMarkdown("My draft", forwarded, true)).toBe(`${forwarded}\nMy draft`);
    });

    it("appends below existing draft content when not preferred above", () => {
      expect(placeForwardedIntroMarkdown("My draft", forwarded, false)).toBe(`My draft${forwarded}`);
    });

    it("places the paste above an existing quote when preferred", () => {
      expect(placeForwardedIntroMarkdown(quote, forwarded, true)).toBe(`${forwarded}${quote}`);
    });
  });
});
