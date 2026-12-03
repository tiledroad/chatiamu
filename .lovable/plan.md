# Username Identity and Private Search

## User experience
- Replace the email/provider sign-in screen with username-and-password sign-up and sign-in, including confirmation, availability feedback, and a one-time recovery code for password resets.
- Keep the existing profile fields, make the avatar persistent, show copyable username and permanent Chatiamu ID, and add the requested username-discovery privacy control.
- Add a search icon beside Meet’s existing controls, a focused exact-match search screen for username or Chatiamu ID, and a real member profile view with existing like/chat rules.

## Data and security
- Extend the existing profile records rather than creating a parallel user system; preserve auth user IDs and existing relationships. Add random immutable public IDs, case-insensitive username uniqueness/reserved-name validation, independent username discoverability, and profile-photo storage.
- Keep password verification in Cloud Auth using a non-deliverable internal alias that users never enter; use backend-only account creation/login, and one-time recovery codes stored only as hashes for password resets.
- Enforce exact-match privacy filtering and request limits in protected database/server operations. Never return email, phone, or unrestricted profile lists; preserve existing discoverability and match permissions.
- No legacy email-account conversion is planned because the app has no real users; existing rows are retained and receive IDs without deleting chat data.

## Validation
- Add focused tests for username validation/normalization, reserved names, permanent ID format, and username privacy semantics.
- Exercise registration/login/recovery, copy controls, profile-photo persistence, exact username and ID search, privacy changes, match-only interaction, refresh, and phone/desktop layout; run lint and the relevant project tests.

## Technical details
- Use TanStack Start server functions for credential operations and Cloud Auth, with service-role access loaded only inside server handlers. Passwords and recovery codes never enter application tables in plaintext.
- Use additive database migration through the Lovable database migration tool; database functions generate/guard IDs, validate ownership, return only minimal profile fields, and rate-limit lookup. Existing route shell and bottom navigation remain in place.
