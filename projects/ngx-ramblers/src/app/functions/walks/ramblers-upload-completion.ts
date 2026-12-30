import { RamblersUploadAudit, Status } from "../../models/ramblers-upload-audit.model";
import { WalkUploadFailure } from "../../models/ramblers-walks-manager.model";
import { UploadedWalkDeletions } from "../../models/walk.model";

export function walkIdsDeletedBy(uploaded: UploadedWalkDeletions, audits: RamblersUploadAudit[], failures: WalkUploadFailure[] | null = null): string[] {
  const forThisUpload = (audits || []).filter(audit => !!uploaded && audit.fileName === uploaded.fileName);
  const succeeded = forThisUpload.length > 0 && forThisUpload.every(audit => audit.status !== Status.ERROR);
  const failuresNamed = forThisUpload.length > 0 && !!failures && failures.every(failure => !!failure.localWalkId);
  return succeeded || failuresNamed
    ? uploaded.walkIds.filter(walkId => succeeded || !failures.some(failure => failure.localWalkId === walkId))
    : [];
}
