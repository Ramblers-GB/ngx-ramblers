import { TestBed } from "@angular/core/testing";
import { describe, expect, it } from "vitest";
import { GpxProposalsService } from "./gpx-proposals.service";
import { GpxParserService } from "./gpx-parser.service";
import { RouteFollowPayloadService } from "./route-follow-payload.service";
import { RouteHeightsService } from "./route-heights.service";
import { AddressQueryService } from "../walks/address-query.service";
import { WalksConfigService } from "../system/walks-config.service";
import { StringUtilsService } from "../string-utils.service";
import { LoggerFactory } from "../logger-factory.service";
import { HttpClient } from "@angular/common/http";
import { WalkGpxField, WalkType } from "../../models/walk.model";

function service(): GpxProposalsService {
  TestBed.configureTestingModule({providers: [
    ...[GpxParserService, RouteFollowPayloadService, RouteHeightsService, AddressQueryService, HttpClient]
      .map(provide => ({provide, useValue: {}})),
    {provide: WalksConfigService, useValue: {walksConfig: () => null}},
    {provide: StringUtilsService, useValue: {asTitle: (value: string) => value}},
    {provide: LoggerFactory, useValue: {createLogger: () => ({warn: () => null})}}
  ]});
  return TestBed.inject(GpxProposalsService);
}

const values: any = {shape: WalkType.LINEAR, miles: 6.7, km: 10.7, ascentMetres: 0, startLocation: null, endLocation: {postcode: "AB1 2CE"}};
const fields = [WalkGpxField.SHAPE, WalkGpxField.END_LOCATION];

describe("filling a walk's finish from its route", () => {
  it("does not give a circular walk a separate finish", () => {
    const proposalsService = service();
    const target: any = {shape: "circular"};
    const proposals = proposalsService.proposals(values, target, fields);
    expect(proposals.find(item => item.field === WalkGpxField.END_LOCATION).apply).toBe(false);
    const applied = proposalsService.apply(proposals.map(item => ({...item, apply: item.field === WalkGpxField.END_LOCATION})), values, target);
    expect(applied).toEqual([]);
    expect(target.end_location).toBeUndefined();
  });

  it("fills the finish when the walk is changed to linear at the same time", () => {
    const proposalsService = service();
    const target: any = {shape: "circular"};
    const proposals = proposalsService.proposals(values, target, fields);
    proposalsService.apply(proposals.map(item => ({...item, apply: true})), values, target);
    expect(target.shape).toBe("linear");
    expect(target.end_location.postcode).toBe("AB1 2CE");
  });

  it("offers the finish already ticked for a linear walk", () => {
    const proposals = service().proposals(values, {shape: "linear"}, fields);
    expect(proposals.find(item => item.field === WalkGpxField.END_LOCATION).apply).toBe(true);
  });
});
