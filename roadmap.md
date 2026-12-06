# CHATIAMU polish

## Messages and navigation redesign

- [x] Use purple-only selected navigation icons and replace Likes with an empty Portfolio page.
- [x] Combine Chats and Likes, add Received/Matched/Sent photo cards, and keep chat actions exclusive to mutual matches.
- [x] Remove the brand header from Messages, Me, and Discover; verify mobile/desktop navigation and run checks.

- [x] Review all main screens and key interactions on phone and desktop.
- [x] Refine cross-screen visual hierarchy, color balance, and interaction clarity while preserving the CHATIAMU palette.
- [x] Verify the main journeys, run checks, and close this roadmap.

## Inbox controls

- [x] Replace the inbox search icon with a latest/earliest message filter.
- [x] Add chat pinning and unpinning, with pinned chats kept at the top.
- [x] Verify the inbox controls on mobile and desktop, and run project checks.

## Appearance controls

- [x] Use light chat colors by default and reserve midnight colors for dark mode.
- [x] Add a profile dark-mode switch and verify both themes on mobile and desktop.
- [x] Use layered neutral-white text in dark mode while retaining purple accents.

## Chat keyboard behavior and sync

- [x] Keep the contact header and composer visible when the mobile keyboard opens.
- [x] Add account sign-in so chat data can sync securely between devices.
- [x] Persist conversations, messages, pins, and sort preference in Lovable Cloud.
- [x] Verify keyboard resizing and signed-in persistence paths, then run project checks.

## Web compatibility upgrade

- [x] Improve the existing screens for phone, tablet, laptop, and wide desktop.
- [x] Add refresh-safe URLs and browser back/forward navigation for existing sections.
- [x] Add branded install support and guarded static-asset/offline caching without private data.
- [x] Review accessibility, metadata, loading/empty states, and existing chat access boundaries.
- [x] Verify key journeys at phone/tablet/desktop sizes; run lint, tests, and preview diagnostics.

## Logo, loading, and launch splash

- [x] Apply the supplied logo to the app header, browser icon, and install icons.
- [x] Use the animated logo mark for account and saved-chat loading states.
- [x] Add a reduced-motion-aware splash with the centered logo and bold CHATIAMU name.
- [x] Verify the animation, phone/desktop layout, icon files, lint, and tests.

## Logo background and splash size

- [x] Remove the square backdrop from the shared logo and app icons.
- [x] Reduce the splash logo size and verify it on a phone screen.

## Real-time messaging interactions

- [x] Confirm real-user messaging and who may start a conversation: only mutual matches can chat.
- [x] Resolve the security review’s deletion finding: restrict Delete for Everyone to the sender while keeping Delete for Me available to either participant.
- [x] Add match-only direct-conversation membership and message/profile foundations without misattributing legacy private messages.
- [x] Add secure message operations, reactions, replies, independent forwarding, separate pins, deletion undo, search, drafts, media, and private real-time updates.
- [x] Build the mobile/desktop interaction surfaces from the recording while preserving CHATIAMU styling.
- [x] Test ownership, 48-hour edits, separate pin/delete scopes, five-second undo, two-account sync, refresh, media, and responsive use; run project checks.

## Username identity and private search

- [x] Add unique usernames, permanent Chatiamu IDs, independent username discoverability, and persistent profile photos without replacing existing profile or chat records.
- [x] Replace the sign-in screen with username/password registration and login, plus one-time recovery codes for password resets.
- [x] Add exact username/ID search from Meet, a real member profile view, and server-enforced search privacy and rate limits.
- [x] Verify registration, username rules, stable IDs, recovery, both search modes, privacy changes, and responsive navigation; run project checks.

## Database security hardening

- [x] Move internal chat visibility checks out of the public API and route signed-in chat/like actions through verified server endpoints.
- [x] Verify zero database security warnings and test signed-in chat/like operations.

## Mutual-match celebration screen

- [x] Build the instant mutual-match celebration screen matching CHATIAMU’s light (white) and dark (purple) palette with overlapping framed profile cards, Back to Meet, and Let’s chat actions.
- [x] Trigger the mutual-match screen automatically from every like flow when a like completes a mutual match (Meet/Discover, Likes Received, and Search/Profile).
- [x] Verify light/dark appearance, Back and Let’s chat navigation, and run lint and tests.

## Profile visitors

- [x] Add private visit tracking with per-visit anonymous snapshots and protected visitor reads.
- [x] Add Visitors to Likes, normal visitor profile navigation, and anonymous browsing preference.
- [x] Verify two-account visits, historical privacy, anonymous API redaction, mobile/dark appearance, lint and tests.

## Visitors navigation and filters

- [x] Move Visitors beside Chat and Likes, with independent All/Identified/Anonymous filters.
- [x] Verify mixed and filtered visits, pagination, privacy, and mobile/desktop navigation; run lint and tests.

## Likes and visitors time filters

- [x] Add a filter control to Likes and to Visitors for newest-first and oldest-first viewing.
- [x] Keep visitor privacy unchanged while ordering visits at the database, and run lint and tests.

## Chat names and inbox search

- [x] Search conversations by original or custom contact name, not message content.
- [x] Add private, persistent custom names from chat profiles only after both participants have sent messages.
- [x] Verify eligibility, privacy, saving, search and refresh with two temporary accounts; all 63 tests, database assertions and lint passed.

## Premium dating profile editor

- [x] Build an Edit/Preview profile experience matching the supplied recordings and CHATIAMU styling.
- [x] Add persistent profile details, prompts, and an owner-secured gallery with separate limits of 10 photos and 10 videos.
- [x] Verify upload limits, save/reload behavior, privacy, mobile/desktop layouts, 66 tests, and lint.

## Monochrome CHATIAMU logo

- [x] Replace the previous purple logo in shared app, loading, and splash mark placements with the supplied black/white logo.
- [x] Replace browser and install icons with the supplied logo and keep app marks legible in light and dark mode.
- [x] Verify logo coverage, contrast, responsive layout, lint, and tests.
