# CHATIAMU Logo, Loading, and Splash Screen

## Build
- Use the supplied chat-bubble logo throughout the app: the main brand header, browser icon, install icons, and startup screen. Retire the older heart-only brand icons.
- Create a reusable animated loading mark from the logo. The chat bubble gently expands and closes while the three dots brighten in sequence to match the supplied video; use it for account and saved-chat loading states.
- Add a short launch splash with the logo centered, “CHATIAMU” centered near the bottom, and a bold, refined type treatment. It appears on a full page launch, not when moving between sections.
- Respect reduced-motion settings and keep the splash layout clean on phones and larger screens.

## Verification
- Compare the loading motion with the reference and inspect the logo/splash on mobile and desktop.
- Check that the favicon and install icons use the supplied logo, then run lint and the relevant tests.

## Technical details
- Keep the original uploaded image as a Lovable asset pointer; create downscaled local PNG derivatives for browser and install icons.
- Implement the splash in the shared app shell and keep animation styles in the existing design-token stylesheet.
