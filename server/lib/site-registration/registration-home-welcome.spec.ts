import expect from "expect";
import { describe, it } from "mocha";
import { welcomeFirst } from "./registration-home-welcome";

describe("home page welcome", () => {
  it("puts the welcome before an appeal, with the appeal under smaller headings", () => {
    const text = "# Can you help?\n\n# [Volunteers needed](/volunteering)\n\nSee our other roles.\n\n# Welcome to our group based within\n\n# Oakford and Elmley\n\nWe walk on Sundays.\n\n## Our footpaths\n\nWe look after them.\n\n# News\n\nRead more.";
    const expected = "# Welcome to our group based within Oakford and Elmley\n\nWe walk on Sundays.\n\n## Our footpaths\n\nWe look after them.\n\n## Can you help?\n\n### [Volunteers needed](/volunteering)\n\nSee our other roles.\n\n# News\n\nRead more.";
    expect(welcomeFirst(text)).toBe(expected);
    expect(welcomeFirst(expected)).toBe(expected);
  });

  it("leaves a page alone when it already starts with a welcome or has none", () => {
    ["# Welcome\n\nHello.\n\n# Can you help?", "# Can you help?\n\nYou are welcome to join us.", ""].forEach(text => expect(welcomeFirst(text)).toBe(text));
  });
});
