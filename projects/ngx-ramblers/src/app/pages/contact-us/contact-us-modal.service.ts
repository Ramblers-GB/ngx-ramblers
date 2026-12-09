import { inject, Injectable } from "@angular/core";
import { BsModalService } from "ngx-bootstrap/modal";
import { ActivatedRoute, Params, Router } from "@angular/router";
import { filter } from "rxjs/operators";
import { ContactUsModalComponent } from "./contact-us-modal.component";
import { LoggerFactory } from "../../services/logger-factory.service";
import { NgxLoggerLevel } from "ngx-logger";
import { CommitteeMember } from "../../models/committee.model";
import { StoredValue } from "../../models/ui-actions.model";
import { ContactUsRequest } from "../../models/contact-us.model";
import { redirectPathFrom } from "../../functions/redirect-path";
import { CONTACT_US_QUERY_SPECS, contactUsRequested } from "../../modules/common/tiptap-editor/contact-us-link";
import { queryValueFrom } from "../../functions/query-params";

@Injectable({
  providedIn: "root"
})
export class ContactUsModalService {
  private modalService = inject(BsModalService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private loggerFactory = inject(LoggerFactory);
  private logger = this.loggerFactory.createLogger("ModalService", NgxLoggerLevel.ERROR);
  private contactModalOpen = false;

  constructor() {
    this.logger.info("ModalService constructed");

    this.route.queryParams.pipe(
      filter(params => contactUsRequested(params))).subscribe(queryParams => {
      this.logger.info("queryParams detected:", queryParams);
      this.openContactModal(queryParams);
    });
  }

  openContactModal(queryParams: Params) {
    if (this.contactModalOpen) {
      this.logger.info("Contact modal already open");
    } else {
      this.contactModalOpen = true;
      const contactUsRequest = this.contactUsRequestFrom(queryParams);
      this.modalService.show(ContactUsModalComponent, {
        class: "modal-lg",
        initialState: {contactUsRequest}
      }).onHidden.subscribe(() => {
        this.contactModalOpen = false;
        this.logger.info("Modal closed");
      });
      this.logger.info("Modal opened with contactUsRequest:", contactUsRequest);
      this.redirectBackToRoute(contactUsRequest);
    }
  }

  openContactModalForMember(committeeMember: CommitteeMember, subject: string, redirect?: string) {
    this.modalService.show(ContactUsModalComponent, {
      class: "modal-lg",
      initialState: {
        committeeMemberOverride: committeeMember,
        contactUsRequest: this.contactUsRequest(null, subject, redirect)
      }
    }).onHidden.subscribe(() => {
      this.logger.info("Modal closed");
    });
    this.logger.info("Modal opened for member:", committeeMember);
  }

  openContactModalForRole(role: string, subject: string, redirect?: string) {
    this.modalService.show(ContactUsModalComponent, {
      class: "modal-lg",
      initialState: {
        contactUsRequest: this.contactUsRequest(role, subject, redirect)
      }
    }).onHidden.subscribe(() => {
      this.logger.info("Modal closed");
    });
    this.logger.info("Modal opened for role:", role);
  }

  private contactUsRequestFrom(queryParams: Params): ContactUsRequest {
    return this.contactUsRequest(
      queryValueFrom(queryParams, StoredValue.ROLE, CONTACT_US_QUERY_SPECS[StoredValue.ROLE]),
      queryValueFrom(queryParams, StoredValue.SUBJECT, CONTACT_US_QUERY_SPECS[StoredValue.SUBJECT]),
      queryValueFrom(queryParams, StoredValue.REDIRECT, CONTACT_US_QUERY_SPECS[StoredValue.REDIRECT]));
  }

  private contactUsRequest(role: string | null, subject: string | null, redirect: string | null | undefined): ContactUsRequest {
    return {role, subject, redirect: redirect || window.location.pathname};
  }

  redirectBackToRoute(contactUsRequest: ContactUsRequest) {
    const path = redirectPathFrom(contactUsRequest.redirect);
    this.logger.info("Redirecting to:", path);
    this.router.navigate([path]);
  }

}
