import express from "express";
import * as authConfig from "../auth/auth-config";
import { requireAnnualReviewAdmin, requireAnnualReviewsEnabled } from "./annual-review-access";
import { receivePhoto, storePhoto } from "./annual-review-photos";
import {
  allReviews,
  changeReviewFullScreen,
  changeReviewStatus,
  changeReviewWidth,
  contribution,
  createPdf,
  createReview,
  createSection,
  deleteSection,
  draftReviews,
  publishedReviews,
  replaceSectionLink,
  requireEditableContribution,
  reviewById,
  reviewForPath,
  reviewPreview,
  saveContribution,
  updateReview,
  updateSection
} from "./annual-review-controllers";

const router = express.Router();

router.get("/published", reviewForPath);
router.use(requireAnnualReviewsEnabled);
router.get("/published-reviews", publishedReviews);
router.get("/preview/:token", reviewPreview);
router.get("/contribution/:token", contribution);
router.put("/contribution/:token", requireEditableContribution, saveContribution);
router.post("/contribution/:token/photos", requireEditableContribution, receivePhoto, storePhoto);
router.get("/draft-reviews", authConfig.authenticate(), requireAnnualReviewAdmin, draftReviews);
router.get("/reviews", authConfig.authenticate(), requireAnnualReviewAdmin, allReviews);
router.post("/reviews", authConfig.authenticate(), requireAnnualReviewAdmin, createReview);
router.post("/photos", authConfig.authenticate(), requireAnnualReviewAdmin, receivePhoto, storePhoto);
router.get("/reviews/:id", authConfig.authenticate(), requireAnnualReviewAdmin, reviewById);
router.put("/reviews/:id", authConfig.authenticate(), requireAnnualReviewAdmin, updateReview);
router.put("/reviews/:id/status", authConfig.authenticate(), requireAnnualReviewAdmin, changeReviewStatus);
router.put("/reviews/:id/width", authConfig.authenticate(), requireAnnualReviewAdmin, changeReviewWidth);
router.put("/reviews/:id/full-screen", authConfig.authenticate(), requireAnnualReviewAdmin, changeReviewFullScreen);
router.post("/reviews/:id/pdf", authConfig.authenticate(), requireAnnualReviewAdmin, createPdf);
router.post("/reviews/:id/sections", authConfig.authenticate(), requireAnnualReviewAdmin, createSection);
router.put("/sections/:sectionId", authConfig.authenticate(), requireAnnualReviewAdmin, updateSection);
router.post("/sections/:sectionId/link", authConfig.authenticate(), requireAnnualReviewAdmin, replaceSectionLink);
router.delete("/sections/:sectionId", authConfig.authenticate(), requireAnnualReviewAdmin, deleteSection);

export const annualReviewRoutes = router;
