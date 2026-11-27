import expect from "expect";
import { describe, it } from "mocha";
import { keys } from "es-toolkit/compat";
import { InboxAddressSearchField, InboxAddressSearchScope } from "../../../projects/ngx-ramblers/src/app/models/inbox.model";
import { addressSearchConditionsFor, addressSearchPaths, domainEmailRegex, exactEmailRegex, personEmailsFrom, personNameRegex } from "./inbox-address-search";

describe("inbox address search", () => {
  describe("addressSearchPaths", () => {
    it("looks at the sender for from:, the recipients and copies for to:, and all of them for any:", () => {
      expect(addressSearchPaths(InboxAddressSearchField.FROM)).toEqual(["from"]);
      expect(addressSearchPaths(InboxAddressSearchField.TO)).toEqual(["to", "cc"]);
      expect(addressSearchPaths(InboxAddressSearchField.ANY)).toEqual(["from", "to", "cc"]);
    });
  });

  describe("regexes", () => {
    it("matches an address exactly, ignoring case", () => {
      expect(exactEmailRegex("andrew_hickling@outlook.com").test("Andrew_Hickling@Outlook.com")).toBe(true);
      expect(exactEmailRegex("a.b@example.com").test("axb@example.com")).toBe(false);
      expect(exactEmailRegex("a@example.com").test("ba@example.com")).toBe(false);
    });

    it("matches a domain and its subdomains, but not a lookalike", () => {
      expect(domainEmailRegex("example.com").test("a@mail.example.com")).toBe(true);
      expect(domainEmailRegex("example.com").test("a@badexample.com")).toBe(false);
    });

    it("matches a person's name however it is spaced, cased or quoted, but not a longer name", () => {
      const regex = personNameRegex("Andrew Hickling");
      expect(regex.test("andrew  hickling")).toBe(true);
      expect(regex.test("\"Andrew Hickling\"")).toBe(true);
      expect(regex.test("Andrew Hickling (Craven)")).toBe(false);
      expect(personNameRegex("Seán O'Brien").test("seán o'brien")).toBe(true);
    });
  });

  describe("addressSearchConditionsFor", () => {
    it("finds a person by name and by every address they have used, named or not", () => {
      const conditions = addressSearchConditionsFor({field: InboxAddressSearchField.ANY, scope: InboxAddressSearchScope.NAME, value: "Andrew Hickling"}, ["secretary@craven.example.org.uk", "andrew_hickling@outlook.com"]);
      const bareMessage = {path: "from.email", value: "andrew_hickling@outlook.com"};
      const matchesBare = conditions.messages.some(condition => {
        const match = condition[bareMessage.path] as {$in: RegExp[]} | undefined;
        return match?.$in.some(regex => regex.test(bareMessage.value));
      });
      expect(matchesBare).toBe(true);
      expect(conditions.messages.map(condition => keys(condition)[0])).toEqual(["from.name", "from.email", "to.name", "to.email", "cc.name", "cc.email"]);
      expect(conditions.external.map(condition => keys(condition)[0])).toEqual(["externalAddress.name", "externalAddress.email"]);
    });

    it("searches by name alone when no addresses are known for them", () => {
      const conditions = addressSearchConditionsFor({field: InboxAddressSearchField.FROM, scope: InboxAddressSearchScope.NAME, value: "Andrew Hickling"}, []);
      expect(conditions.messages.map(condition => keys(condition)[0])).toEqual(["from.name"]);
    });

    it("does not match the conversation's other party for to:", () => {
      const conditions = addressSearchConditionsFor({field: InboxAddressSearchField.TO, scope: InboxAddressSearchScope.ADDRESS, value: "a@example.com"}, []);
      expect(conditions.messages.map(condition => keys(condition)[0])).toEqual(["to.email", "cc.email"]);
      expect(conditions.external).toEqual([]);
    });
  });

  describe("personEmailsFrom", () => {
    it("keeps each address once and leaves out the group's own addresses", () => {
      expect(personEmailsFrom([" Andrew_Hickling@Outlook.com", "andrew_hickling@outlook.com", "secretary@group.example.org.uk", null, "not-an-address"], new Set(["secretary@group.example.org.uk"])))
        .toEqual(["andrew_hickling@outlook.com"]);
    });
  });
});
