import { currentMemberSession } from "./member-session";
import { compare, hash } from "bcryptjs";
import { isString } from "es-toolkit/compat";
import { NextFunction, Request, Response } from "express";
import jwt from "jsonwebtoken";
import { uid } from "rand-token";
import passport from "passport";
import { envConfig } from "../env-config/env-config";
import passportJwt from "passport-jwt";
import { DateTime } from "luxon";
import { dateTimeFromMillis, dateTimeNow } from "../shared/dates";
import { Member } from "../../../projects/ngx-ramblers/src/app/models/member.model";
import { applyViewAs } from "./local-view-as";

let passportInitialised = false;

function secret(): string {
  return envConfig.auth().secret;
}

function initialisePassport() {
  if (passportInitialised) {
    return;
  }

  const passportOpts = {
    jwtFromRequest: passportJwt.ExtractJwt.fromAuthHeaderAsBearerToken(),
    secretOrKey: secret()
  };

  passport.use(new passportJwt.Strategy(passportOpts, (jwtPayload, done) => {
    const expirationDate: DateTime = dateTimeFromMillis(jwtPayload.exp * 1000);
    if (expirationDate.toMillis() < dateTimeNow().toMillis()) {
      return done(null, false);
    }
    currentMemberSession(jwtPayload.memberId).then(member => done(null, member || false)).catch(error => done(error, false));
  }));

  passportInitialised = true;
}

const fastExpire = false;
const ONE_DAY = {auth: 60 * 60 * 12, refresh: 60 * 60};
const THIRTY_SECONDS = {auth: 30, refresh: 30};

export const tokenExpiry = fastExpire ? THIRTY_SECONDS : ONE_DAY;

export function hashValue(value) {
  return hash(value, 10);
}

export function randomToken() {
  return uid(256);
}

export function signValue(value: string | object, expiry: number) {
  return jwt.sign(value, secret(), {expiresIn: expiry});
}

export function compareValue(inputValue: string, storedValue: string) {
  if (!isString(inputValue) || !isString(storedValue) || inputValue.length === 0 || storedValue.length === 0) {
    return Promise.resolve(false);
  } else {
    return compare(inputValue, storedValue);
  }
}

export function compareMemberPassword(input: string, stored: string): Promise<boolean> {
  if (!isString(input) || !input || !isString(stored) || !stored) {
    return Promise.resolve(false);
  } else if (stored.startsWith("$2")) {
    return compareValue(input, stored);
  } else {
    return Promise.resolve(input === stored);
  }
}

export function authenticate() {
  initialisePassport();
  return (req: Request, res: Response, next: NextFunction) => {
    passport.authenticate("jwt", {session: false}, (error: Error | null, user: unknown) => {
      if (error) {
        next(error);
      } else if (!user) {
        res.status(401).json({error: "Unauthorized"});
      } else {
        req.user = user;
        applyViewAs(req).then(() => next()).catch(error => res.status(error.status || 500).json({error: error.message}));
      }
    })(req, res, next);
  };
}

export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  const user = req.user as Partial<Member>;
  const isAdmin = !!(user?.memberAdmin || user?.contentAdmin || user?.fileAdmin ||
    user?.walkAdmin || user?.volunteerAdmin || user?.socialAdmin || user?.treasuryAdmin || user?.financeAdmin);
  if (!isAdmin) {
    res.status(403).json({error: "Admin access required"});
    return;
  }
  next();
}

export function requireMemberAdmin(req: Request, res: Response, next: NextFunction): void {
  const user = req.user as Partial<Member>;
  if (user?.memberAdmin) {
    next();
  } else {
    res.status(403).json({error: "Member admin access required"});
  }
}

export function requireWalkAdmin(req: Request, res: Response, next: NextFunction): void {
  const user = req.user as Partial<Member>;
  if (user?.walkAdmin) {
    next();
  } else {
    res.status(403).json({error: "Walk admin access required"});
  }
}

export function requireFileOrMemberAdmin(req: Request, res: Response, next: NextFunction) {
  const user = req.user as Partial<Member>;
  if (!user?.fileAdmin && !user?.memberAdmin) {
    res.status(403).json({error: "File or member admin access required"});
    return;
  }
  next();
}

export function optionalAuthenticate() {
  initialisePassport();
  return (req, res, next) => {
    passport.authenticate("jwt", {session: false}, (err, user) => {
      if (user) {
        req.user = user;
        applyViewAs(req).then(() => next()).catch(error => res.status(error.status || 500).json({error: error.message}));
      } else if (/^Bearer\s+\S+/i.test(req.headers?.authorization || "")) {
        res.status(401).json({error: "Token expired or invalid"});
      } else {
        next();
      }
    })(req, res, next);
  };
}
