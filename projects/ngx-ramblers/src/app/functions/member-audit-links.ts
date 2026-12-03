import { Params } from "@angular/router";
import {
  LEGACY_BREVO_SECTION_AUDIT_SUB_TABS,
  LEGACY_BREVO_SECTION_QUERY_PARAM,
  LEGACY_MEMBER_RAW_DATA_TAB,
  MemberAdminModalTab,
  MemberAuditSubTab
} from "../models/mail.model";
import { StoredValue } from "../models/ui-actions.model";

function legacyAuditSubTab(params: Params): MemberAuditSubTab | null {
  const modalTab = params?.[StoredValue.MODAL_TAB];
  if (modalTab === LEGACY_MEMBER_RAW_DATA_TAB) {
    return MemberAuditSubTab.RAW_DATA;
  } else if (modalTab === MemberAdminModalTab.BREVO) {
    return LEGACY_BREVO_SECTION_AUDIT_SUB_TABS[params?.[LEGACY_BREVO_SECTION_QUERY_PARAM]] ?? null;
  } else {
    return null;
  }
}

export function legacyMemberAuditQueryParams(params: Params): Params | null {
  const auditSubTab = legacyAuditSubTab(params);
  if (auditSubTab) {
    return {[StoredValue.MODAL_TAB]: MemberAdminModalTab.AUDIT, [StoredValue.AUDIT_SUB_TAB]: auditSubTab, [LEGACY_BREVO_SECTION_QUERY_PARAM]: null};
  } else if (params?.[LEGACY_BREVO_SECTION_QUERY_PARAM]) {
    return {[LEGACY_BREVO_SECTION_QUERY_PARAM]: null};
  } else {
    return null;
  }
}
