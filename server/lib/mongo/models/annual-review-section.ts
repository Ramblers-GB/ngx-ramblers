import mongoose from "mongoose";
import { ensureModel } from "../utils/model-utils";
import { AnnualReviewSection } from "../../../../projects/ngx-ramblers/src/app/models/annual-review.model";

const annualReviewSectionSchema = new mongoose.Schema({
  reviewId: {type: String, required: true},
  slug: {type: String, required: true},
  title: {type: String, required: true},
  summary: {type: String},
  chapter: {type: String, required: true},
  layout: {type: String, required: true},
  order: {type: Number, required: true},
  body: {type: String},
  byline: {type: String},
  pullQuote: {type: String},
  photos: [{type: Object}],
  figures: [{type: Object}],
  status: {type: String, required: true},
  groupCode: {type: String},
  logo: {type: String},
  contributorMemberId: {type: String},
  contributorName: {type: String},
  contributorEmail: {type: String},
  reviewNote: {type: String},
  token: {type: String, required: true, unique: true},
  updatedAt: {type: Number},
  submittedAt: {type: Number}
}, {collection: "annualReviewSections"});

annualReviewSectionSchema.index({reviewId: 1, slug: 1}, {unique: true});

export const annualReviewSection: mongoose.Model<AnnualReviewSection> = ensureModel<AnnualReviewSection>("annual-review-section", annualReviewSectionSchema);
