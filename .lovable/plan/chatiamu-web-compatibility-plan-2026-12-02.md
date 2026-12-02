# CHATIAMU web compatibility plan

## Current state

CHATIAMU currently has one browser route with local navigation between Meet, Discover, Likes, Messages, and Me, plus a Premium preview. The app already has mobile and desktop styling, account-gated chat, cloud-saved messages/pins/sort order, and a two-column desktop inbox. Discovery profiles and several profile actions remain prototype-only; calls, attachments, voice notes, real-time chat, wallet, marketplace, location discovery, and paid subscriptions are not implemented.

## What to build

1. **Responsive app layouts** — refine the existing screens for phone, tablet, laptop, and wide desktop instead of stretching the phone UI. Keep the mobile discovery card, fixed bottom navigation, and keyboard-safe chat behavior; make desktop navigation and discovery/inbox layouts comfortable and consistent.
2. **Browser navigation** — give existing sections stable, refresh-safe URLs and browser back/forward behavior while preserving the current home experience and screen functionality. Do not invent routes for product areas that do not exist yet.
3. **Installable app support** — add CHATIAMU’s branded install metadata and icons, then implement the requested static-app caching/update behavior with preview-safe registration. Never cache private chat content, credentials, or personal account data; make no offline promise for private features.
4. **Compatibility and safety review** — check metadata, accessibility, responsive images, loading/empty/error states, and existing chat authorization boundaries without changing database structure or broadening access.
5. **Verification** — test key existing journeys and browser refresh on mobile, tablet, and desktop sizes; run project lint/tests and inspect the preview for layout or runtime errors.

## Scope boundaries

Preserve the CHATIAMU palette, current mobile experience, existing Cloud tables and access rules, and all working interactions. This upgrade will not claim to add real-time delivery, calls, voice notes, media attachments, location-based matching, wallet/marketplace transactions, notifications, or paid subscriptions; those capabilities do not exist in the current app and need separate product and backend work. The Premium screen remains a preview unless real subscription rules and payments are separately requested.

## Technical approach

Use the existing TanStack Start and React app; do not rebuild it or replace its navigation framework. Add route files only for sections already present, and keep app-internal data access behind current browser/auth patterns. Use the PWA skill’s guarded service-worker setup for static assets only, excluding sensitive and authenticated content. Keep the existing single-route discovery prototype as the default entry experience.
