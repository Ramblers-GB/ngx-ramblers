import { DOCUMENT } from "@angular/common";
import { inject, Injectable } from "@angular/core";
import { EMAILED_ACCESS_COOKIE, EmailedAccessKey } from "../../models/committee.model";
import { StoredValue } from "../../models/ui-actions.model";
import { QUERY_ID, queryValueFrom } from "../../functions/query-params";
import { emailedAccessCookieValue, emailedAccessKeysFromCookieHeader, mergedEmailedAccessKeys, unexpiredEmailedAccessKeys } from "../../functions/emailed-access";
import { DateUtilsService } from "../date-utils.service";

@Injectable({
  providedIn: "root"
})
export class EmailedAccessService {

  private documentRef = inject(DOCUMENT);
  private dateUtils = inject(DateUtilsService);
  private lastCapturedKey: string = null;
  private lastCheckedSearch: string = null;
  private cachedStoredKeys: string[] = null;
  private cachedStoredKeysAt = 0;
  private static readonly STORED_KEYS_CACHE_MS = 1000;

  active(): boolean {
    return this.keys().length > 0;
  }

  grantsFile(committeeFileId: string): boolean {
    return !!committeeFileId && this.keys().some(entry => entry.payload.committeeFileId === committeeFileId);
  }

  captureKeyFromAddress(): void {
    const search = this.documentRef.location?.search || "";
    if (search !== this.lastCheckedSearch) {
      this.lastCheckedSearch = search;
      const key = queryValueFrom(new URLSearchParams(search), StoredValue.ACCESS, QUERY_ID);
      if (key && key !== this.lastCapturedKey) {
        this.lastCapturedKey = key;
        const merged = mergedEmailedAccessKeys(this.storedKeys(), key, this.nowSeconds());
        const secure = this.documentRef.location?.protocol === "https:" ? "; Secure" : "";
        this.documentRef.cookie = `${EMAILED_ACCESS_COOKIE}=${emailedAccessCookieValue(merged)}; Path=/; SameSite=Lax${secure}`;
        this.cachedStoredKeys = null;
      }
    }
  }

  private keys(): EmailedAccessKey[] {
    this.captureKeyFromAddress();
    return unexpiredEmailedAccessKeys(this.storedKeys(), this.nowSeconds());
  }

  private storedKeys(): string[] {
    const now = this.dateUtils.nowAsValue();
    if (!this.cachedStoredKeys || now - this.cachedStoredKeysAt > EmailedAccessService.STORED_KEYS_CACHE_MS) {
      this.cachedStoredKeys = emailedAccessKeysFromCookieHeader(this.documentRef.cookie);
      this.cachedStoredKeysAt = now;
    }
    return this.cachedStoredKeys;
  }

  private nowSeconds(): number {
    return Math.floor(this.dateUtils.nowAsValue() / 1000);
  }
}
