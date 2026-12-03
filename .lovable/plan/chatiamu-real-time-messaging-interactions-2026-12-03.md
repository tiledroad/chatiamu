# CHATIAMU real-time messaging interactions

## What will change

- Keep the existing CHATIAMU light-first palette and shared navigation, while replacing the text-only chat surface with a real direct-message experience.
- Recreate the recording’s interaction patterns: message long-press/tap action sheet, quick emoji row, multi-select toolbar, recipient picker with search, delete choices, pinned-message banner, and a five-second Undo notice.
- Add replies with jump/highlight, independent forwarded copies, 48-hour sender-only text edits, reactions, shared and personal pins, Delete for Me / Everyone, conversation search, drafts, message status, and image/video/audio attachments with usable reply/forward/action behavior.
- Do not add group destinations or pretend calls are available; groups are not present in the app today.

## How it will work

1. Establish real, discoverable member identities and direct-conversation eligibility using the account system. The working default is that only mutual matches can start chats; the answer card can change this before implementation.
2. Extend the existing chat data model additively with shared participant membership and message metadata. Keep existing account-owned conversation rows untouched; they lack recipient IDs and cannot safely be attributed to another person.
3. Enforce membership and ownership in database policies and atomic database operations. Keep shared pins separate from per-user pins, and per-user hides separate from shared deletion. Validate edits against the immutable creation time and enforce the 48-hour limit outside the interface as well.
4. Persist pending deletion and its deadline so Undo works after refresh and across devices. Exclude pending/finalized items from ordinary reads and search; never physically remove a message until the undo window expires.
5. Add private per-conversation live notifications for message changes, reactions, pins, and visibility. Use optimistic UI with rollback on failure, deduplication by message ID, and reconnection refreshes.
6. Add the interaction controls and private attachment handling in the existing inbox/chat screen, with pagination for message history and responsive desktop/mobile layouts.

## Verification

- Add focused tests for the 48-hour boundary, immutable creation time, per-user versus shared state, message ownership, and deletion/undo behavior.
- Verify key actions in the UI and with two signed-in accounts, including refresh and live updates; verify mobile and desktop layouts.
- Run lint and relevant existing/new tests, then inspect current preview build and browser diagnostics. Report any two-account or media infrastructure limits honestly.

## Technical details

- Keep the current chat modules and authenticated client; do not create a second client-side message store.
- Use additive database migrations, explicit table grants, RLS, and database-side authorization for writes. Use the private realtime doorbell pattern rather than broad unfiltered table subscriptions.
- Attachments use private storage access; forward operations copy immutable message content/attachment references and attribution snapshots rather than linking to live source content.
- Preserve existing owner-only messages without guessing a recipient or changing their ownership; groups remain out of scope until group conversations exist.