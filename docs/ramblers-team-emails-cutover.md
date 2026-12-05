# Running Ramblers Team Emails

## What it depends on

- [`@ramblers/sf-contract` v1.0.4](https://github.com/Ramblers-GB/ramblers-salesforce-contract/releases/tag/v1.0.4) mirrors Head office's published Ramblers Team Emails 1.0.2. Its CI fails if the SwaggerHub document changes, so an unannounced spec edit shows up there first.
- The contract also accepts known places where the live feed breaks the published spec, such as `null` for `canViewMemberData` and `canViewVolunteerData`. Without that, one bad record rejects the whole supporter response.
- Each site needs Head office's base URL, an API key for each group code, and the site's team code.
- Unsubscribe writeback has its own `unsubscribeWritebackEnabled` switch. It is off by default and has no control in System Settings. Leave it off until Head office confirms what an unsubscribe changes ([Ramblers-GB/head-office-requests#8](https://github.com/Ramblers-GB/head-office-requests/issues/8), [Ramblers-GB/head-office-requests#9](https://github.com/Ramblers-GB/head-office-requests/issues/9)).

## Turning it on for a site

1. Record the current member count and keep the latest Insight Hub import and audit.
2. Enter the base URL and API keys in System Settings → External Systems → Ramblers Team Emails, without copying credentials into source control, logs or support documents.
3. Confirm the team code with Head office.
4. Test the connection before enabling the integration.
5. Enable Ramblers Team Emails and run the first full load.
6. Review new, changed, unchanged and missing-supporter counts before applying them.
7. Check the signed-in administrators' `canViewMemberData`, `canViewVolunteerData` and audience permissions before sending email.

## Keeping an eye on it

- Review the member bulk-load audit after each load.
- Check bounce writeback results in the member subscription audit.
- If a load or the connection test fails with a validation error, the live feed has sent something the published spec does not allow. Accept it in the contract with a new patch version, move NGX to that version, and raise it with Head office on the [Head office requests board](https://github.com/Ramblers-GB/head-office-requests/issues).

## Rolling back

1. Disable Ramblers Team Emails in System Settings.
2. Leave unsubscribe writeback off.
3. Re-import the retained Insight Hub export if member data must be restored.
4. Review the member bulk-load audit before applying any deletion or account-disable workflow.
5. Keep failed writeback audit records for a later retry. Do not infer consent or membership from an API failure.

## Known limits

- The API returns full snapshots, not incremental changes.
- A supporter missing from a later snapshot has no published meaning, so NGX keeps the previous record for review.
- When the site's team code is an area code, NGX calls each group in the area in turn. Area-wide responses do not say which group a supporter belongs to ([Ramblers-GB/head-office-requests#32](https://github.com/Ramblers-GB/head-office-requests/issues/32)).
- Granular group and area consent is not included.
- Supporter fields still needed to retire Insight Hub exports are tracked in [Ramblers-GB/ngx-ramblers#334](https://github.com/Ramblers-GB/ngx-ramblers/issues/334).
