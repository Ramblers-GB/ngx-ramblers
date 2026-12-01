import expect from "expect";
import { afterEach, describe, it } from "mocha";
import sinon from "sinon";
import { Request, Response } from "express";
import * as systemConfigModule from "../config/system-config";
import * as configController from "../mongo/controllers/config";
import { contentMetadata } from "../mongo/models/content-metadata";
import { AccessLevel } from "../../../projects/ngx-ramblers/src/app/models/member-resource.model";
import { WalksConfig } from "../../../projects/ngx-ramblers/src/app/models/walks-config.model";
import { SystemConfig } from "../../../projects/ngx-ramblers/src/app/models/system.model";
import { dropBoxFilesForUpdate, ensurePhotoDropBoxAlbum, isPhotoDropBoxAlbumName, photoAlbumCurator, publicContributionAllowedForAlbum, uploadedFileRejections, withPhotoDropBoxRedacted } from "./photo-contribution-access";
import { ContentMetadataItem } from "../../../projects/ngx-ramblers/src/app/models/content-metadata.model";
import { UploadedFile } from "../../../projects/ngx-ramblers/src/app/models/aws-object.model";
import { PageContent, PageContentType } from "../../../projects/ngx-ramblers/src/app/models/content-text.model";
import { RamblersEventType } from "../../../projects/ngx-ramblers/src/app/models/ramblers-walks-manager.model";

describe("photo contribution access", () => {
  const navbar = {pages: [{title: "Walks", href: "walks"}, {title: "Socials", href: "socials"}]};
  const navbarPages = [
    {path: "walks", rows: [{type: PageContentType.EVENTS, events: {eventTypes: [RamblersEventType.GROUP_WALK]}}]},
    {path: "socials", rows: [{type: PageContentType.EVENTS, events: {eventTypes: [RamblersEventType.GROUP_EVENT]}}]}
  ] as PageContent[];
  const defaultConfig = {group: navbar} as SystemConfig;
  const walksOnlyPublic = {walkPhotoContributionAccessLevel: AccessLevel.PUBLIC} as WalksConfig;
  const walksMembersOnly = {walkPhotoContributionAccessLevel: AccessLevel.LOGGED_IN_MEMBER} as WalksConfig;
  const dropBoxMembersOnly = {group: navbar, photoDropBox: {accessLevel: AccessLevel.LOGGED_IN_MEMBER}} as SystemConfig;
  const dropBoxPublic = {group: navbar, photoDropBox: {accessLevel: AccessLevel.PUBLIC}} as SystemConfig;

  it("accepts documents but rejects programs and oversized files sent by contributors", () => {
    const files = [
      {originalname: "newsletter.pdf", size: 2048},
      {originalname: "minutes.docx", size: 4096},
      {originalname: "setup.exe", size: 1024},
      {originalname: "survey.mov", size: 60 * 1024 * 1024}
    ] as UploadedFile[];
    expect(uploadedFileRejections(files)).toEqual([
      "setup.exe: programs and scripts can't be sent",
      "survey.mov: larger than 50 MB"
    ]);
    expect(uploadedFileRejections(files.slice(0, 2))).toEqual([]);
  });

  it("recognises the drop box album by its configured or default name", () => {
    expect(isPhotoDropBoxAlbumName(defaultConfig, "/photo-drop-box/")).toEqual(true);
    expect(isPhotoDropBoxAlbumName({photoDropBox: {albumName: "/shared/drop/"}} as SystemConfig, "shared/drop")).toEqual(true);
    expect(isPhotoDropBoxAlbumName(defaultConfig, "walks/photos/2026/2026-11-30-wye")).toEqual(false);
  });

  it("does not open member-only walk albums when only the drop box is public", () => {
    expect(publicContributionAllowedForAlbum(walksMembersOnly, dropBoxPublic, navbarPages, "photo-drop-box")).toEqual(true);
    expect(publicContributionAllowedForAlbum(walksMembersOnly, dropBoxPublic, navbarPages, "walks/photos/2026/2026-11-30-wye")).toEqual(false);
  });

  it("does not open the drop box when only walk albums are public", () => {
    expect(publicContributionAllowedForAlbum(walksOnlyPublic, dropBoxMembersOnly, navbarPages, "photo-drop-box")).toEqual(false);
    expect(publicContributionAllowedForAlbum(walksOnlyPublic, dropBoxMembersOnly, navbarPages, "walks/photos/2026/2026-11-30-wye")).toEqual(true);
  });

  it("follows the walk photo access level when the drop box has none of its own", () => {
    expect(publicContributionAllowedForAlbum(walksOnlyPublic, defaultConfig, navbarPages, "photo-drop-box")).toEqual(true);
    expect(publicContributionAllowedForAlbum(walksMembersOnly, defaultConfig, navbarPages, "photo-drop-box")).toEqual(false);
  });

  it("does not open any walk album when no navbar page lists group walks and no path is configured", () => {
    const noEventsPage = {group: {pages: [{title: "Walks", href: "walks"}]}} as SystemConfig;
    expect(publicContributionAllowedForAlbum(walksOnlyPublic, noEventsPage, [], "walks/photos/2026/2026-11-30-wye")).toEqual(false);
  });

  it("only opens albums under the navbar walk or social photo paths when walk albums are public", () => {
    expect(publicContributionAllowedForAlbum(walksOnlyPublic, defaultConfig, navbarPages, "socials/photos/2026/2026-12-05-quiz")).toEqual(true);
    expect(publicContributionAllowedForAlbum(walksOnlyPublic, defaultConfig, navbarPages, "committee/agm-2026")).toEqual(false);
    expect(publicContributionAllowedForAlbum(walksOnlyPublic, defaultConfig, navbarPages, "walks/photos-archive/2026")).toEqual(false);
  });

  it("follows configured walk photo base paths, including extra ones", () => {
    const configured = {group: {walkPhotoAlbumBasePath: "/gallery/walks/", walkPhotoAlbumExtraBasePaths: ["old-walks"]}} as SystemConfig;
    expect(publicContributionAllowedForAlbum(walksOnlyPublic, configured, navbarPages, "gallery/walks/2026/2026-11-30-wye")).toEqual(true);
    expect(publicContributionAllowedForAlbum(walksOnlyPublic, configured, navbarPages, "old-walks/2019/2019-05-01-downs")).toEqual(true);
    expect(publicContributionAllowedForAlbum(walksOnlyPublic, configured, navbarPages, "walks/photos/2026/2026-11-30-wye")).toEqual(false);
  });

  describe("ensurePhotoDropBoxAlbum", () => {
    const sandbox = sinon.createSandbox();
    afterEach(() => sandbox.restore());

    function response(): Response & {statusCode?: number; body?: any} {
      const res = {} as Response & {statusCode?: number; body?: any};
      res.status = (code: number) => { res.statusCode = code; return res; };
      res.json = (body: any) => { res.body = body; return res; };
      return res;
    }

    it("creates the drop box album for a visitor the first time when the drop box is public", async () => {
      sandbox.stub(systemConfigModule, "systemConfig").resolves(dropBoxPublic);
      sandbox.stub(configController, "queryKey").resolves({value: walksMembersOnly} as never);
      sandbox.stub(contentMetadata, "findOne").returns({lean: async () => null} as never);
      const create = sandbox.stub(contentMetadata, "create").resolves({toObject: () => ({_id: "album-1", rootFolder: "carousels", name: "photo-drop-box", files: []})} as never);
      const res = response();
      await ensurePhotoDropBoxAlbum({} as Request, res);
      expect(create.calledOnce).toBe(true);
      expect(res.body.response.name).toEqual("photo-drop-box");
    });

    it("returns the existing album without creating another", async () => {
      sandbox.stub(systemConfigModule, "systemConfig").resolves(dropBoxPublic);
      sandbox.stub(configController, "queryKey").resolves({value: walksMembersOnly} as never);
      sandbox.stub(contentMetadata, "findOne").returns({lean: async () => ({_id: "album-1", rootFolder: "carousels", name: "photo-drop-box", files: []})} as never);
      const create = sandbox.stub(contentMetadata, "create");
      const res = response();
      await ensurePhotoDropBoxAlbum({} as Request, res);
      expect(create.called).toBe(false);
      expect(res.body.response.id).toEqual("album-1");
    });

    it("asks a visitor to log in when the drop box is for members only", async () => {
      sandbox.stub(systemConfigModule, "systemConfig").resolves(dropBoxMembersOnly);
      sandbox.stub(configController, "queryKey").resolves({value: walksMembersOnly} as never);
      const create = sandbox.stub(contentMetadata, "create");
      const res = response();
      await ensurePhotoDropBoxAlbum({} as Request, res);
      expect(res.statusCode).toEqual(401);
      expect(create.called).toBe(false);
    });
  });

  describe("photo drop box privacy", () => {
    const mine = {image: "mine.jpg", draft: true, uploadedBy: "member-1"} as ContentMetadataItem;
    const theirs = {image: "theirs.jpg", draft: true, uploadedBy: "member-2", uploadedByEmail: "alex.reed@example.com", uploadNote: "From the picnic"} as ContentMetadataItem;
    const visitors = {image: "visitor.jpg", draft: true, uploadedBy: null, uploadedByEmail: "sam.lee@example.com"} as ContentMetadataItem;
    const dropBox = {id: "album-1", name: "photo-drop-box", files: [mine, theirs, visitors]};
    const walkAlbum = {id: "album-2", name: "walks/photos/2026/2026-11-30-wye", files: [mine, theirs]};
    const images = (files: ContentMetadataItem[]) => files.map(file => file.image);

    it("treats content, walk and social admins as curators, and nobody else", () => {
      expect(photoAlbumCurator({contentAdmin: true})).toEqual(true);
      expect(photoAlbumCurator({walkAdmin: true})).toEqual(true);
      expect(photoAlbumCurator({socialAdmin: true})).toEqual(true);
      expect(photoAlbumCurator({memberAdmin: true})).toEqual(false);
      expect(photoAlbumCurator(null)).toEqual(false);
    });

    it("shows a member only their own drop box files", () => {
      const body = withPhotoDropBoxRedacted({response: dropBox}, defaultConfig, {memberId: "member-1"}, []);
      expect(images(body.response.files)).toEqual(["mine.jpg"]);
    });

    it("shows a visitor only the files they have just added", () => {
      const body = withPhotoDropBoxRedacted({response: dropBox}, defaultConfig, {}, ["visitor.jpg"]);
      expect(images(body.response.files)).toEqual(["visitor.jpg"]);
    });

    it("hides drop box files in album lists and in queries that leave out the album name", () => {
      const listed = withPhotoDropBoxRedacted({response: [dropBox, walkAlbum]}, defaultConfig, {}, []);
      const unnamed = withPhotoDropBoxRedacted({response: {id: "album-1", files: dropBox.files}}, defaultConfig, {}, []);
      expect(listed.response[0].files).toEqual([]);
      expect(images(listed.response[1].files)).toEqual(["mine.jpg", "theirs.jpg"]);
      expect(unnamed.response.files).toEqual([]);
    });

    it("leaves other albums, including older albums without a name, alone", () => {
      const legacy = withPhotoDropBoxRedacted({response: {contentMetaDataType: "home", files: [theirs]}}, defaultConfig, {}, []);
      expect(images(withPhotoDropBoxRedacted({response: walkAlbum}, defaultConfig, {}, []).response.files)).toEqual(["mine.jpg", "theirs.jpg"]);
      expect(images(legacy.response.files)).toEqual(["theirs.jpg"]);
    });

    it("keeps everyone else's files unchanged when a member saves the drop box", () => {
      const requested = [{...mine, uploadNote: "Edited"}, {image: "new.jpg", draft: true, uploadedBy: "member-1"}, {image: "theirs.jpg"}] as ContentMetadataItem[];
      const files = dropBoxFilesForUpdate(dropBox.files, requested, {memberId: "member-1"});
      expect(images(files)).toEqual(["mine.jpg", "new.jpg", "theirs.jpg", "visitor.jpg"]);
      expect(files.find(file => file.image === "theirs.jpg").uploadNote).toEqual("From the picnic");
    });
  });
});
