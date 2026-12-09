import { decodeQueryValue, encodeQueryValue, kebabWords } from "./query-value-codec";
import { QueryValueKind, QueryValueSpec } from "../models/query-value.model";

function roundTrip(value: string | string[], spec: QueryValueSpec) {
  const encoded = encodeQueryValue(value, spec);
  return {encoded, decoded: decodeQueryValue(encoded, spec)};
}

describe("query value codec", () => {
  describe("kebabWords", () => {
    it("splits camel case and punctuation into lower-case words without splitting numbers from letters", () => {
      expect(kebabWords("memberCount")).toBe("member-count");
      expect(kebabWords("[NGX production]")).toBe("ngx-production");
      expect(kebabWords("HTMLEditor")).toBe("html-editor");
      expect(kebabWords("6b17bbc08527960ca94a3e88")).toBe("6b17bbc08527960ca94a3e88");
      expect(kebabWords("Café walks")).toBe("cafe-walks");
    });
  });

  describe("every kind round-trips", () => {
    const LONDON_MIDNIGHT = String(Date.UTC(2026, 11, 8));
    const cases: {name: string; value: string | string[]; spec: QueryValueSpec; encoded: string; decoded?: string | string[]}[] = [
      {name: "enum with camel-case values", value: "memberCount", spec: {kind: QueryValueKind.KEBAB, values: ["memberCount", "createdDate"]}, encoded: "member-count"},
      {name: "kebab tab", value: "scheduled-tasks", spec: {kind: QueryValueKind.KEBAB}, encoded: "scheduled-tasks"},
      {name: "search text", value: "ngx production", spec: {kind: QueryValueKind.TEXT}, encoded: "ngx production"},
      {name: "group code", value: "KT01", spec: {kind: QueryValueKind.CODE}, encoded: "kt01"},
      {name: "flag", value: "true", spec: {kind: QueryValueKind.BOOLEAN}, encoded: "true"},
      {name: "mongo id", value: "6b17bbc08527960ca94a3e88", spec: {kind: QueryValueKind.VERBATIM}, encoded: "6b17bbc08527960ca94a3e88"},
      {name: "uid", value: "1f0c2a4e-77aa-4b1c-9d2e-0a1b2c3d4e5f", spec: {kind: QueryValueKind.VERBATIM}, encoded: "1f0c2a4e-77aa-4b1c-9d2e-0a1b2c3d4e5f"},
      {name: "date", value: LONDON_MIDNIGHT, spec: {kind: QueryValueKind.DATE}, encoded: "2026-12-08"},
      {name: "date and time", value: String(Date.UTC(2026, 11, 8, 5, 30)), spec: {kind: QueryValueKind.DATE_TIME}, encoded: "2026-12-08-05-30"},
      {name: "list of enum values", value: ["dormant", "liveSite"], spec: {kind: QueryValueKind.KEBAB, list: true, values: ["dormant", "liveSite"]}, encoded: "dormant--live-site"},
      {name: "list of ids", value: ["6b17bbc08527960ca94a3e88", "6b1876fa8527960ca94a92cc"], spec: {kind: QueryValueKind.VERBATIM, list: true}, encoded: "6b17bbc08527960ca94a3e88--6b1876fa8527960ca94a92cc"},
      {name: "list of kebab items that themselves contain hyphens", value: ["walk-view", "area-group"], spec: {kind: QueryValueKind.KEBAB, list: true}, encoded: "walk-view--area-group"}
    ];
    cases.forEach(testCase => {
      it(testCase.name, () => {
        const {encoded, decoded} = roundTrip(testCase.value, testCase.spec);
        expect(encoded).toBe(testCase.encoded);
        expect(encoded).toMatch(testCase.spec.kind === QueryValueKind.TEXT ? /.*/ : /^[a-z0-9-]+$/);
        expect(decoded).toEqual(testCase.decoded ?? testCase.value);
      });
    });
  });

  it("keeps numbers exact, including decimals and negatives", () => {
    expect(roundTrip("-1.0834", {kind: QueryValueKind.NUMBER}).decoded).toBe("-1.0834");
  });

  it("still reads links saved before the codec: millisecond dates and comma lists", () => {
    expect(decodeQueryValue("1796679016942", {kind: QueryValueKind.DATE_TIME})).toBe("1796679016942");
    expect(decodeQueryValue("dormant,liveSite", {kind: QueryValueKind.KEBAB, list: true, values: ["dormant", "liveSite"]})).toEqual(["dormant", "liveSite"]);
    expect(encodeQueryValue("dormant,liveSite", {kind: QueryValueKind.KEBAB, list: true})).toBe("dormant--live-site");
  });

  it("drops empty values so the key leaves the address", () => {
    expect(encodeQueryValue(null, {kind: QueryValueKind.KEBAB})).toBeNull();
    expect(encodeQueryValue("", {kind: QueryValueKind.TEXT})).toBeNull();
    expect(encodeQueryValue([], {kind: QueryValueKind.KEBAB, list: true})).toBeNull();
  });
});

describe("free text in the URL", () => {
  const spec = {kind: QueryValueKind.TEXT};
  ["ngx production", "Spring  Walk ", "alex.reed@example.com", "/about-us", "café 2026", "[NGX production]", "Pang Valley--Kent, 50%"]
    .forEach(text => it(`keeps "${text}" exactly as typed`, () => {
      expect(encodeQueryValue(text, spec)).toBe(text);
      expect(decodeQueryValue(text, spec)).toBe(text);
    }));
});
