import { Request, Response } from "express";
import debug from "debug";
import { EMAIL_SIGNATURE_MAX_LENGTH, EMAIL_SIGNATURES_MAX, MemberCookie } from "../../../../projects/ngx-ramblers/src/app/models/member.model";
import { validEmailSignatures } from "../../../../projects/ngx-ramblers/src/app/functions/email-composer-signature";
import { member as memberModel } from "../models/member";
import * as mongooseClient from "../mongoose-client";
import { envConfig } from "../../env-config/env-config";

const debugLog = debug(envConfig.logNamespace("member-email-signatures"));

export async function changeMemberEmailSignatures(req: Request, res: Response): Promise<void> {
  const memberId = (req.user as MemberCookie)?.memberId;
  const signatures = validEmailSignatures(req.body?.signatures);
  if (!memberId) {
    res.status(401).json({message: "Sign in to save your signatures."});
  } else if (!signatures) {
    res.status(400).json({message: `You can keep up to ${EMAIL_SIGNATURES_MAX} signatures. Each needs a name and can be up to ${EMAIL_SIGNATURE_MAX_LENGTH} characters long, and only one can be added to new emails.`});
  } else {
    try {
      const member = await mongooseClient.execute(() => memberModel.findByIdAndUpdate(memberId, {$set: {emailSignatures: signatures}}, {new: true}).select("emailSignatures").lean());
      if (member) {
        res.status(200).json({signatures: member.emailSignatures || []});
      } else {
        res.status(404).json({message: "Member not found."});
      }
    } catch (error) {
      debugLog("Saving email signatures failed", error);
      res.status(500).json({message: "Your signatures could not be saved."});
    }
  }
}
