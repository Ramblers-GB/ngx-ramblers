![NGX-Ramblers Logo](https://ngx-ramblers.org.uk/api/aws/s3/logos/21b1e74f-f0f0-4ad3-9bf4-6d894ed02fcd.png)

# Welcome to NGX-Ramblers!

![Deploy to Fly.io (main)](https://github.com/Ramblers-GB/ngx-ramblers/actions/workflows/build-push-and-deploy-ngx-ramblers-docker-image.yml/badge.svg?branch=main)

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![GitHub issues](https://img.shields.io/github/issues/Ramblers-GB/ngx-ramblers)](https://github.com/Ramblers-GB/ngx-ramblers/issues)

[NGX-Ramblers](https://ngx-ramblers.org.uk/) is a [free and open-source platform](https://github.com/Ramblers-GB/ngx-ramblers) for building and running Ramblers group and area websites in the Ramblers brand, without the webmaster needing technical or programming skills.

**NGX-Ramblers is a fully supported Ramblers project.** It began as more than 13 years of voluntary work by members of [Kent Ramblers](https://ngx-ramblers.org.uk/how-to/committee/editing-content/example-pages/site-migrations/kent-ramblers) and is now available to any Ramblers group or area.

- Visit the [Project website](https://ngx-ramblers.org.uk/) to find out more. It is the documentation centre for the project and is itself built with NGX-Ramblers, so every page you see there is an example of what your group can create.
- Explore the [Codebase Evolution snapshot](https://ramblers-gb.github.io/ngx-ramblers/codebase-evolution-stats.html) (or open `codebase-evolution-stats.html` locally) for interactive charts covering the development journey.
- Each site has an **About this version** page and **Release Notes** pages, so members can see what is running and what has changed.

## Get the NGX Ramblers app

The **NGX Ramblers** app for iPhone and Android puts your group's walks programme and maps in your pocket. Choose your area and group when you first open it, then follow walk routes with a compass and progress tracking, record your own routes, and keep using maps offline.

<a href="https://apps.apple.com/gb/app/ngx-ramblers/id6821450594"><img src="projects/ngx-ramblers/src/app/assets/images/local/apple-badge.svg" alt="Download on the App Store" height="48"></a>
<a href="https://play.google.com/store/apps/details?id=org.ngxramblers.walking"><img src="projects/ngx-ramblers/src/app/assets/images/local/google-play-badge.png" alt="Get it on Google Play" height="48"></a>

## What does NGX-Ramblers do?

- It gives your group a complete website that your webmaster can build and run _without ever writing a line of HTML, JavaScript or CSS_.
- Pages can be added to any nesting depth, and filled with text, images, action buttons, albums, maps, walks and events using a WYSIWYG content management system that produces pages in the Ramblers brand automatically.
- Every change is made live on the running site. Software updates are rolled out centrally, so webmasters never have to install a release.
- It is the email system Head office's email project has put forward for delivering [General Council](https://www.ramblers.org.uk/about-us/how-we-are-run/about-general-council) [Motion 2025[7]](https://cdn.ramblers.org.uk/media/files/2025-motions.pdf), so groups and areas can email their members easily and safely. See [Email for Ramblers groups and areas](#email-for-ramblers-groups-and-areas).
- Behind the public site sits a full set of Admin and Committee tools for managing members, walks, events, email, the committee inbox, documents and meetings.

## Getting your group started

NGX-Ramblers is a hosted service. We run the website, the email, the hosting and the backups, and every improvement reaches your site automatically. Your group just uses it: there is nothing to install, nothing to maintain and no technical knowledge needed.

Moving from your current website is taken care of for you. Our migration service brings across your pages, photos and documents and sets up your new site, so you don't need to do any of the work yourselves.

To get started, [register your group or area](https://ngx-ramblers.org.uk/register) on the project website.

## What's in it?

### Website and content

- WYSIWYG page editing ([TipTap](https://tiptap.dev/)) with headings, links, tables, images, action buttons, carousels, albums, maps and event listings, all arranged in rows and columns.
- Content templates for generated layouts, image cropping with focal points, and click-to-edit images while editing the site.
- Photo albums with grid, carousel and Timeline views, HEIC photo support, and the option for members to submit walk photos for approval.
- Access levels on navbar items, pages and content rows (public, not logged in, members, committee and so on).
- Full-text site search, a site map page, tag-based filtering of events and heading links on content pages.
- Legacy URL redirects, so links to a group's old website keep working after a move.
- The [How-To guides](https://ngx-ramblers.org.uk/how-to/committee) on the project website.

### Walks and events

- The group's walks programme, read from and published to [Ramblers Walks Manager](https://walks-manager.ramblers.org.uk/walks-manager), including in-place editing, image sync, CSV import with leader matching, and joint walk leaders.
- Walk leaders and members can create walks themselves, with a regular walking day and start time, a suggested tidy-up of the title and description, and walk details filled from a GPX file.
- Social and group events, with booking forms, per-event email settings, booker email export and "add to calendar" links.
- Calendar views and calendar subscriptions.
- Notice board event rows that pick out particular walks with their own notices, and upcoming cancellations.
- Walks presented to search engines as events, and promotion of walks and events to [Facebook](https://www.facebook.com/) and [Instagram](https://www.instagram.com/), with control over who can publish.

### Maps, routes and the walking app

- Walk maps using [OS Maps](https://osdatahub.os.uk/) and [OpenStreetMap](https://www.openstreetmap.org/), start-point pins with precise placement, and driving directions from your current location or a postcode.
- A route library: import routes from [OS Maps](https://explore.osmaps.com/), GPX files or ESRI shapefiles, plot and edit routes on the map, work out ascent from the terrain, and generate turn-by-turn directions.
- Area maps, and Locate pages for showing a grid reference, postcode or coordinates on an OS map.
- The **NGX Ramblers** phone app for [iPhone](https://apps.apple.com/gb/app/ngx-ramblers/id6821450594) and [Android](https://play.google.com/store/apps/details?id=org.ngxramblers.walking) (built with [Capacitor](https://capacitorjs.com/)), which opens on the group's maps and programme, follows a route with a compass, progress tracking and snapping to paths, records routes in the background, works offline with cached map tiles, and exports recorded routes as GPX files.

### Members and Ramblers data

- Member records kept in step with Ramblers Head office supporter data through the [Ramblers Team Emails API](https://github.com/Ramblers-GB/ramblers-salesforce-contract), with a per-field policy for which side wins, and member bulk loads from Ramblers membership exports.
- Member Admin with filters, field origin badges, audit history, login audit, deleted-member records and "View as" for checking what a member can see.
- Member self-service: profile, mailing preferences, photographs and video opt-out, and unsubscribe links.
- Committee roles mapped to members, with role email addresses on the group's own domain, and kept in step with the roles members hold in the Ramblers data: differences are listed in Committee Settings to apply, or applied automatically after each load if the group chooses.
- Rights-of-way volunteer management, parish lists and parish officer reports.

### Email for Ramblers groups and areas

At the 2025 [General Council](https://www.ramblers.org.uk/about-us/how-we-are-run/about-general-council), [Motion 2025[7]](https://cdn.ramblers.org.uk/media/files/2025-motions.pdf) asked Ramblers to give Area and Group officers a proper way to email their members. Head office looked at the products on the market, found none that did the job at a sensible cost, and turned instead to systems already built by members and used by groups. NGX-Ramblers is one of them, and Head office's email project has put it forward as a way of delivering the motion.

Much of the work on NGX-Ramblers in 2026 has gone into making that happen. For your group, it means:

- **Your members are already there.** Your membership list can come straight from Ramblers, so it stays up to date without anyone copying addresses around. Groups can also load it from a Ramblers membership export.
- **Members' wishes are respected.** Your group can choose to follow the email preferences members have given Ramblers, and when a member unsubscribes, Ramblers is told too.
- **Newsletters that look the part.** Write a newsletter, a quick update or a one-off message in one place, in the Ramblers brand, with photos, attachments and your upcoming walks and events dropped in for you. Each member gets a copy addressed to them.
- **Sent from the role, not the person.** Emails come from addresses like secretary@ on your group's own website address, so replies go to whoever holds the role and nobody's personal email is exposed.
- **No more To instead of Bcc mistakes.** Each member gets their own copy, so nobody sees anyone else's address.
- **See what happened.** Find out who received your email, whose address bounced and what each member has been sent.
- **Ready-made emails.** Password reset emails go out automatically, and ready-made emails make it quick to welcome new members or contact members whose membership has lapsed.
- **Don't need a website?** NGX-Lite gives groups and areas the member and email tools on their own, alongside the website they already have.

None of this needs technical knowledge. See [Getting your group started](#getting-your-group-started).

### Committee inbox and mail clients

- A shared committee inbox for role addresses (chair@, secretary@ and so on), delivered from [Gmail](https://workspace.google.com/products/gmail/) or directly through [Cloudflare Email Routing](https://developers.cloudflare.com/email-routing/), with per-role privacy, notifications, folders, drag-to-file, junk filtering, full mailbox search and attachment previews for Word, Excel, PowerPoint and calendar files.
- SMTP and IMAP access, so committee members can use [Apple Mail](https://support.apple.com/mail), [Outlook](https://www.microsoft.com/microsoft-365/outlook) or [Thunderbird](https://www.thunderbird.net/), plus import of a whole mailbox from another mail provider.
- [Contact Us](https://ngx-ramblers.org.uk/contact-us) pages that route enquiries to the right committee role without exposing personal email addresses.

### Committee tools

- Committee documents and minutes with access levels, in-browser viewing on any device, Word and PDF conversion, and themed documents written in the editor.
- Video meetings using self-hostable [Jitsi](https://jitsi.org/), with guest invites, camera and microphone checks, recording and AI-summarised minutes.
- AGM statistics with selectable periods and emailed reports, expenses claims with a cost per mile set to the [HMRC mileage rate](https://www.gov.uk/government/publications/rates-and-allowances-travel-mileage-and-fuel-allowances) by default and driving distances worked out for you, and a committee drop box for photos.

### Social media

- [Facebook](https://www.facebook.com/) and [Instagram](https://www.instagram.com/) feeds on the home page, and publishing of walks, events and albums to Facebook and Instagram with a preview before posting.
- [Meetup](https://www.meetup.com/) publishing of walks and venues.

### New sites, migration and hosting

- Self-service site registration for groups and areas, which builds a finished-looking site and can import content, photos and documents from the group's old website.
- Platform administration for the hosted estate: environment setup, [Fly.io](https://fly.io/) hosting, [MongoDB Atlas](https://www.mongodb.com/atlas) clusters, [Amazon S3](https://aws.amazon.com/s3/) storage, [Cloudflare](https://www.cloudflare.com/) DNS and email routing, health checks, memory diagnostics, nightly backups and restore.
- SEO and analytics: generated `sitemap.xml` and `robots.txt`, a public content export API, [Google Search Console](https://search.google.com/search-console) verification and cookieless [Cloudflare Web Analytics](https://www.cloudflare.com/web-analytics/).

## What third-party systems can NGX-Ramblers connect to?

- [Ramblers Walks Manager](https://walks-manager.ramblers.org.uk/walks-manager): reading walks and groups, and publishing walks.
- [Ramblers Team Emails API](https://github.com/Ramblers-GB/ramblers-salesforce-contract): Head office supporter data and marketing consent for members.
- [Brevo](https://www.brevo.com/): mailing lists, transactional email and campaigns.
- [Facebook](https://www.facebook.com/) and [Instagram](https://www.instagram.com/): feeds and publishing.
- [Meetup](https://www.meetup.com/): publishing walks and venues, listing events.
- [OS Maps](https://osdatahub.os.uk/) and [OpenStreetMap](https://www.openstreetmap.org/): map views, route editing, GPX authoring and OS basemaps. OS Maps needs an API key.
- [Google Maps](https://developers.google.com/maps): driving distances for expenses. Needs an API key.
- [Valhalla](https://valhalla.github.io/valhalla/) and [OSRM](https://project-osrm.org/), via the public [FOSSGIS](https://www.fossgis.de/) servers: turn-by-turn route directions, snapping to paths in the app, and driving distances when there is no Google Maps key. No API keys required.
- [Gmail](https://workspace.google.com/products/gmail/) and [Cloudflare Email Routing](https://developers.cloudflare.com/email-routing/): the committee inbox.
- [Jitsi](https://jitsi.org/): video meetings.
- Any [OpenAI-compatible](https://platform.openai.com/docs/api-reference) AI provider: drafting newsletter overviews, walk write-ups, album titles and meeting minutes. Optional.

### Geocoding and location services (no API keys required)

- [postcodes.io](https://postcodes.io/): UK postcode lookup, reverse geocoding and grid references.
- [Nominatim](https://nominatim.openstreetmap.org/): OpenStreetMap place name search and address lookup.

## Why the name NGX-Ramblers?

The NGX prefix is there because the web framework under the project is [Angular](https://angular.dev/), and "ngx" is the prefix traditionally used for Angular libraries shared with the wider community. As a webmaster or committee member you never need to know anything about Angular: you only ever use the admin screens and pages that it builds.

## How-To?

The [How-To](https://ngx-ramblers.org.uk/how-to/committee) area on the project website covers managing your group website: creating and editing pages, albums and action buttons, managing members, walks and social events, committee information and email.

## Technologies used by NGX-Ramblers

You don't need to understand any of these to use NGX-Ramblers, but for the curious:

- [Angular 21](https://angular.dev/) with [RxJS](https://rxjs.dev/) and [es-toolkit](https://github.com/es-toolkit/es-toolkit) for the frontend.
- [TipTap](https://tiptap.dev/) for WYSIWYG editing of pages, emails and documents.
- [PrimeNG](https://primeng.org/), [PrimeIcons](https://primeng.org/icons) and [ngx-bootstrap](https://valor-software.com/ngx-bootstrap) on top of [Bootstrap 5](https://getbootstrap.com/) and Ramblers Sass tokens.
- [Leaflet](https://leafletjs.com/), [@bluehalo/ngx-leaflet](https://github.com/bluehalo/ngx-leaflet), [leaflet.markercluster](https://github.com/Leaflet/Leaflet.markercluster), [proj4](https://proj.org/) and [proj4leaflet](https://github.com/kartena/Proj4Leaflet) for maps and routes.
- [Capacitor](https://capacitorjs.com/) for the iOS and Android walking app.
- [Chart.js](https://www.chartjs.org/) with [ng2-charts](https://valor-software.com/ng2-charts/) for statistics and analytics.
- [Luxon](https://moment.github.io/luxon/) for dates and times.
- [ngx-markdown](https://github.com/jfcere/ngx-markdown), [marked](https://marked.js.org/) and [turndown](https://github.com/mixmark-io/turndown) for markdown conversion; [mammoth](https://github.com/mwilliamson/mammoth.js) and [docx](https://docx.js.org/) for Word documents.
- [ng-gallery](https://ngx-gallery.netlify.app/), [ng2-file-upload](https://valor-software.com/ng2-file-upload/), [ngx-image-cropper](https://github.com/Mawi137/ngx-image-cropper), [ngx-tagify](https://github.com/Brakebein/ngx-tagify) and [ngx-capture](https://github.com/Wanchai/ngx-capture) for media.
- [Node.js](https://nodejs.org/) 24 LTS with [Express](https://expressjs.com/) and WebSockets for the backend API.
- [MongoDB Atlas](https://www.mongodb.com/atlas) with [mongoose](https://mongoosejs.com/) for data, and [AWS S3](https://aws.amazon.com/s3/) for media, documents and backups.
- Our own IMAP server, plus [smtp-server](https://nodemailer.com/extras/smtp-server/) for sending, so mail clients can connect to the committee inbox; [imapflow](https://imapflow.com/) for importing a mailbox from another provider.
- [Serenity/JS](https://serenity-js.org/) with [Playwright](https://playwright.dev/) for browser automation of Walks Manager and site migration.
- [Fly.io](https://fly.io/) for hosting (web app, integration worker and Jitsi), and [Cloudflare](https://www.cloudflare.com/) for DNS, email routing, Workers and analytics.

## Contributing

- Read [AGENTS.md](AGENTS.md) first: it holds the code style, lint rules and git workflow that every contributor (human or AI agent) follows.
- A site admin can generate a [contributor environment](https://www.ngx-ramblers.org.uk/how-to/committee/release-notes/2026-05-17-issue-272) for their group, so a developer can run NGX-Ramblers locally against that group's data. The setup steps are in [docs/contributing](docs/contributing/contributor-environment-bundle.md).
- Problems and ideas go on the [issue tracker](https://github.com/Ramblers-GB/ngx-ramblers/issues).

## Contact Us

If you'd like to talk about whether NGX-Ramblers is right for your group or area, please get in touch through the [Contact Us page](https://ngx-ramblers.org.uk/contact-us) on the project website.

We host your website for you and can migrate content from your current group website to give your new site a head start. To get started, [register your group or area](https://ngx-ramblers.org.uk/register) on the project website. If you would rather host it yourself, we can talk about that too.
