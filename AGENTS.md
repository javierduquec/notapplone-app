This is an Expo/React Native mobile application. Prioritize mobile-first patterns, performance, and cross-platform compatibility.

## Expo has changed — do not trust your training data

Expo ships breaking changes every SDK release. APIs you remember are likely renamed, moved, or removed. Before writing any code that touches an Expo, EAS, or React Native API:

1. Read the major version of the `expo` package in `package.json`.
2. Fetch the matching versioned docs: `https://docs.expo.dev/versions/v<major>.0.0/`
3. For anything else, fetch https://docs.expo.dev/llms.txt — an index of all Expo docs with corrections to common LLM misconceptions. Follow its links to the specific page you need; never answer from memory.

## Commands

Use `bunx` instead of `npx` if the project uses bun (`bun.lock` present).

```bash
npx expo install <package>  # ALWAYS use instead of npm/yarn/pnpm/bun add — resolves SDK-compatible versions
npx expo start              # start the dev server
npx expo lint               # lint
npx tsc --noEmit            # typecheck
npx expo-doctor             # diagnose dependency and config issues
npx expo install --fix      # fix incompatible package versions
```

Run lint and typecheck before declaring any task done.

## Navigation & Routing

- Use **Expo Router** for all navigation. Routes live in `src/app/` — every file there is a screen, `_layout.tsx` files define navigators. Keep non-route code (components, hooks, utils) outside `src/app/`.
- Import `Link`, `router`, and `useLocalSearchParams` from `expo-router`.
- Docs: https://docs.expo.dev/router/introduction.md

## Building with EAS

Use EAS to build, sign, and submit the app in the cloud (`eas build`, `eas submit`) and to ship over-the-air updates (`eas update`) — no local Xcode or Android Studio required. Run EAS CLI as `bunx eas-cli <command>` in Bun projects, or `npx eas-cli@latest <command>` otherwise; substitute that for bare `eas` in docs examples.
Docs: https://docs.expo.dev/eas/index.md

## Rules

- If `ios/` and `android/` directories do not exist, they are generated (Continuous Native Generation). Never create or edit them by hand — configure native behavior in `app.json` and config plugins.
- Expo Go only includes its bundled native modules. After adding a library with native code, the app needs a development build: `npx expo run:ios|android` locally, or `eas build --profile development`.
- Prefer recommended Expo modules over third-party libraries, and check your available skills before adding dependencies. Docs: https://docs.expo.dev/versions/latest/index.md
# Custom Agent Rules - Mobile Application (Expo / React Native)

## Context
This is a cross-platform mobile application for Android and iOS built with Expo (SDK 58) and React Native. Maintain clean component structure, responsive mobile-first patterns, and performant layouts for smartphones and tablets.

## Animations & Interactions
- Use React Native's `Animated` and `react-native-reanimated` with GPU hardware acceleration (`useNativeDriver: true`, transform-based scale/translate/opacity).
- Apply fluid spring dynamics and custom easing curves for all gestures, presses, and transitions.

## Skills
- Incorporate design engineering principles from `.agents/skills/emil-design.md` for all UI and layout micro-interactions.
- Apply UI/UX Pro Max design patterns from `.agents/skills/uiux-promax.md` to establish consistent dark palettes, high-contrast accessible typography, and vector icons (`@expo/vector-icons`).
# UI/UX Design System Guidelines for NotapPlone (React Native / Expo)

Act as a Senior Product Designer specializing in Apple Human Interface Guidelines (iOS 18 / visionOS aesthetic). Avoid technical, rigid, or enterprise database layouts. Apply the following visual language to all components:

1. **Design Style: Frosted Glassmorphism & Soft Bento UI**
   - For overlays, bottom sheets, floating action bars, and map HUD cards, use a translucent Frosted Glass aesthetic (`expo-blur` BlurView with `intensity={65}` and `tint="light"` or `"dark"`, combined with `backgroundColor: 'rgba(255, 255, 255, 0.72)'`).
   - Add a subtle specular glass border to floating panels: `borderWidth: 1`, `borderColor: 'rgba(255, 255, 255, 0.5)'`.

2. **Friendly Geometry (Squircle & Pill Shapes)**
   - Never use sharp corners (`borderRadius: 4` or `8`).
   - Cards & Bento containers: `borderRadius: 24`.
   - Buttons, inputs, and status badges: `borderRadius: 999` (full pill shape) or `16`.
   - Floating navigation bars: detached from screen edges (`marginHorizontal: 16`, `bottom: 24`, `borderRadius: 32`).

3. **Color Palette (Warm & Trustworthy)**
   - App Background (non-map screens): Soft Cloud Alabaster (`#F8FAFC`), never stark `#FFFFFF`.
   - Primary Surface (Cards): Pure White (`#FFFFFF`) with soft elevation or translucent glass.
   - Brand / Trust Primary: Deep Cobalt Navy (`#0B192C`) for primary text and structural icons.
   - Secondary Text: Cool Slate (`#64748B`) for subtitles and metadata (avoid technical harsh black).
   - Community Action / Radar Accent: Warm Electric Amber (`#FF6500`), accompanied by soft pastel badge backgrounds (`#FFF0E6`) for friendly visual hierarchy.

4. **Soft Ambient Shadows (Elevation)**
   - Avoid harsh black drop shadows. Use diffused ambient shadows:
     `shadowColor: '#0B192C'`, `shadowOffset: { width: 0, height: 8 }`, `shadowOpacity: 0.06`, `shadowRadius: 20`, `elevation: 4`.

5. **Typography & Micro-Copy Layout**
   - Generous whitespace (`padding: 20` inside cards, `gap: 12` or `16` between elements).
   - Group technical data (like GPS coordinates, battery level, or distance radius) into friendly visual pills/chips with icons instead of raw text strings.
   
