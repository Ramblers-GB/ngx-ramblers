import expect from "expect";
import { describe, it } from "mocha";
import { convertCommittee, roleWithMappingList, roleWithSingleMapping } from "./20261127120000-built-in-role-mappings-list";

describe("built-in role mappings list migration", () => {
  it("turns a single built-in role mapping into a list", () => {
    expect(roleWithMappingList({type: "treasurer", builtInRoleMapping: "TREASURER"})).toEqual({type: "treasurer", builtInRoleMappings: ["TREASURER"]});
  });

  it("gives a role with an empty mapping an empty list", () => {
    expect(roleWithMappingList({type: "chairman", builtInRoleMapping: null})).toEqual({type: "chairman", builtInRoleMappings: []});
  });

  it("leaves roles without the old field alone", () => {
    expect(roleWithMappingList({type: "chairman", builtInRoleMappings: ["WALKS_CO_ORDINATOR"]})).toEqual({type: "chairman", builtInRoleMappings: ["WALKS_CO_ORDINATOR"]});
  });

  it("does not add roles or contact-us entries to a committee that has none", () => {
    expect(convertCommittee({expenses: {costPerMile: 0.3}}, roleWithMappingList)).toEqual({expenses: {costPerMile: 0.3}});
  });

  it("converts both the roles and the contact-us copies", () => {
    expect(convertCommittee({roles: [{type: "treasurer", builtInRoleMapping: "TREASURER"}], contactUs: {treasurer: {type: "treasurer", builtInRoleMapping: "TREASURER"}}}, roleWithMappingList))
      .toEqual({roles: [{type: "treasurer", builtInRoleMappings: ["TREASURER"]}], contactUs: {treasurer: {type: "treasurer", builtInRoleMappings: ["TREASURER"]}}});
  });

  it("keeps the first mapping when rolled back", () => {
    expect(roleWithSingleMapping({type: "chairman", builtInRoleMappings: ["WALKS_CO_ORDINATOR", "CONTACT_US"]})).toEqual({type: "chairman", builtInRoleMapping: "WALKS_CO_ORDINATOR"});
  });
});
