import mongoose from "mongoose";
import { ensureModel } from "../utils/model-utils";
import { AnnualReview } from "../../../../projects/ngx-ramblers/src/app/models/annual-review.model";

const annualReviewSchema = new mongoose.Schema({
  path: {type: String, required: true, unique: true},
  year: {type: Number, required: true},
  title: {type: String, required: true},
  organisation: {type: String},
  introduction: {type: String},
  cover: {type: Object},
  figures: [{type: Object}],
  eventText: {type: String},
  credits: {type: String},
  deadline: {type: Number},
  pdfFile: {type: String},
  booklets: [{type: Object}],
  filesNeededAt: {type: Number},
  filesStartedAt: {type: Number},
  filesCreatedAt: {type: Number},
  filesError: {type: String},
  contentWidth: {type: Number},
  fullScreen: {type: Boolean},
  status: {type: String, required: true},
  updatedAt: {type: Number},
  previewToken: {type: String, required: true, unique: true}
}, {collection: "annualReviews"});

export const annualReview: mongoose.Model<AnnualReview> = ensureModel<AnnualReview>("annual-review", annualReviewSchema);
