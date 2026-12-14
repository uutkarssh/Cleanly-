# Cleanly for Android — port plan

Cleanly is an Electron + React (Vite, TypeScript) disk cleaner for Windows and macOS. This port
reuses the React UI with [Capacitor](https://capacitorjs.com) and implements every native feature
in a Kotlin plugin that follows `shared/types.ts`, so the same typed contract drives the desktop
and Android bridges.

- Upstream source: https://github.com/0xCodez/cleanly (read in full before this plan was written)
- Target repo: https://github.com/uutkarssh/Cleanly-
- Desktop (Windows/macOS) builds keep working — no existing behaviour is rewritten, only extended.

Legend: **Possible** = full behaviour on Android; **Limited** = works with reduced scope;
**Not possible** = Android forbids it, and the UI says so honestly instead of faking it.

## Screens and features

| Screen / feature | Desktop behaviour | Android behaviour | Permission | Feasibility |
|---|---|---|---|---|
| Smart Scan (home) | Junk scan + one-tap clean of safe caches, space-map preview, live cards for Speed / Protection / Apps | Same UI. Junk scan covers this app's cache + accessible shared storage; live cards read Android equivalents (startup count from system, protection score from Android status). Scan runs in a background thread with progress + Cancel. | none for app cache; (see Cleanup for shared storage) | Possible (Limited scope: only places an app can reach, see Cleanup) |
| Cleanup | Finds temp files, browser caches, app caches, crash reports, dev caches, Recycle Bin, old downloads; groups labelled Safe / Review / Permanent | **Only this app's cacheDir/codeCacheDir/externalCacheDir + accessible shared storage** (Download/ Documents/ Pictures/ … via SAF is out of scan scope; only java.io-visible shared dirs are scanned). For other apps' caches the screen offers a button that **opens Android Settings → Storage** so the user clears them there; Android forbids a normal app from touching another app's `cacheDir`. | none | Limited |
| Space Map | Bubbles sized by folder size, drill-down, drive switcher (C:, D:…) | Bubbles over the shared-storage tree (All-files access). Sources: primary shared storage only (Android exposes one shared volume per app in most devices; SD card appears as a second volume when present via `getExternalFilesDirs`). Other apps' `Android/data` + `Android/obb` are invisible on Android 11+ by design — shown as a "not accessible" note, not scanned. | MANAGE_EXTERNAL_STORAGE ("All files access"), requested when opening this screen | Limited |
| Large Files | Biggest files ≥ N MB across home + all fixed drives | Files ≥ N MB in shared storage. Same filters, sort, Trash. | All files access | Limited (shared storage only) |
| Duplicates | Content-hashed duplicate groups, keep-newest, trash the rest | Same, over shared storage, hashing ≥ 1 MB files with cancel. | All files access | Limited (shared storage only) |
| Applications | Every installed app, size, last-used, uninstaller | Non-system apps with launcher intents + sizes (sizes Limited: apks + `getPackageInfo` sizes, not full data dirs), last-used via UsageStats, and uninstall via Android's own uninstall dialog (`ACTION_DELETE`). System apps show as built-in (canUninstall=false). | QUERY_ALL_PACKAGES for listing (declared; Play would need a justification, sideload/CI build is fine); PACKAGE_USAGE_STATS ("Usage access" special grant) only for last-used column | Limited |
| Speed | Lists login/startup items, toggles them off | Shows how many apps can start at boot / foreground-service starts, **links to system Settings** (Applications / Special app access / Display over other apps etc.). Apps cannot disable other apps' startup: Android does not allow it, so no toggles. | none | Not possible (by design — link-out only) |
| Protection | Defender / Gatekeeper state, definitions age, score | Shows screen-lock state (isDeviceSecure / keyguard), biometrics presence, and **Android security patch date** (Build.VERSION.SECURITY_PATCH) with Google Play system update note. Realtime/FW rows shown as "Unknown" or "On" where the OS reports them. | none | Limited |
| Assistant | Claude / ChatGPT with your own key; names/paths/sizes only | Same. API key stored in **Android Keystore** (encrypted); requests go provider-direct over HTTPS; only names, paths and sizes are sent — same prompt and validation as desktop (`AiContext` unchanged). | INTERNET (normal permission, installed-time) | Possible |
| Settings | Theme, background, large-file threshold, confirm-before-clean, key management, about | Same + a **Trash** row (open in-app trash folder) | none | Possible |
| Support (Tip) | Stripe checkout link | **Hidden on Android** — per instructions the Tip screen is not part of the Android build (nav entry not rendered). | none | Not possible (removed on Android) |
| Feedback | Bug/idea/love report | In-app form; on Android it composes an email intent (mailto:) instead of POST (endpoint is empty upstream anyway). | mailto intent | Limited |
| Trash | — (desktop uses the OS bin) | **New screen**: in-app Trash folder where deleted user files are moved, with Restore and a confirm-before-permanent-delete. | All files access for restore; trash lives inside app dir | Possible |
| Onboarding permission prompt | — | Explains All-files access before opening the grant screen; denied → screens stay usable, show empty state + retry. | — | Possible |

## Architecture

```
shared/types.ts            unchanged contract (both bridges)
electron/                   unchanged desktop main process
src/
  api.ts                    picks window.cleanly (Electron) → Capacitor bridge → demo mock
  android/bridge.ts         CleanlyApi implementation over @capacitor/core plugin calls
  android/permissions.ts    request/check/rationalise helpers
  (screens unchanged except responsive layout + new Trash screen)
android/                    Capacitor project
  app/src/main/java/…/CleanlyPlugin.kt      one @CapacitorPlugin with methods mirroring CleanlyApi
  app/src/main/java/…/scan/*.kt             walkers, junk defs, hashing, trash (background coroutines)
  app/src/main/AndroidManifest.xml          activity, permissions, queries
.github/workflows/android.yml               JDK + Gradle + capacitor sync + assembleDebug → APK
```

Progress events (`onProgress`) flow over a Capacitor `@PluginEvent` channel — same payload shape
(`ScanProgress`). IPC method names mirror `API_METHODS` one-to-one.

## Android permission map

| Permission | Why | Asked when | Denied behaviour |
|---|---|---|---|
| MANAGE_EXTERNAL_STORAGE | Space Map / Large Files / Duplicates / Trash restore | first open of those screens, after an explainer | screens show a grant-needed empty state; nothing crashes |
| QUERY_ALL_PACKAGES | list installed apps | install-time manifest | app list works; sizes/last-used marked unknown |
| PACKAGE_USAGE_STATS | last-used column in Applications | toggle in Applications | column shows "—", everything else works |
| INTERNET | Assistant | install-time | assistant errors gracefully |
| Keystore (not a permission) | API key storage | on save | save reports failure |

## Safety rules carried over from desktop

1. Only known places: category ids decide paths, never renderer-sent paths (same as desktop).
2. Storage roots, `Android/data`, `Android/obb`, `/proc`-style trees: never walked or deleted.
3. Cache kinds deleted for good; **user files always move to the in-app Trash** first and can be
   restored; permanent delete needs an explicit confirm.
4. Locked/in-use files are skipped and counted, never fail the whole clean.
5. Scans run off the UI thread, report progress, and can be **cancelled** mid-walk.
6. Symlinks are not followed (never — same rule as `electron/services/walk.ts`).

## UI adaptation (same visual language)

- Same colours, fonts (Onest/Unbounded/JetBrains Mono), icons, glass bubbles, WebGL shader and
  animations. Only the layout adapts.
- Breakpoints at 320 / 360 / 390 / 412 / 600+ dp, portrait + landscape.
- Top sidebar collapses into a **bottom bar with the 4 main items + "More"** (sheet listing the
  secondary screens). Drawers/sheets: dimmed backdrop, scroll lock behind, close on Back key and
  on backdrop tap, content scrolls inside.
- Safe-area insets respected (cutouts, gesture nav, keyboard via `adjustResize`), touch targets
  ≥ 48dp, no hover-only affordances, long names truncate with ellipsis, no horizontal scroll,
  one z-index scale for overlays.

## Build & release

- `npm run build` (Vite) → `cap sync` → Gradle `assembleDebug` (signed with CI-generated debug
  keystore) in GitHub Actions on the user's repo; APK attached to a v0.1.0 **pre-release**.
- Quality gate before release: `npm run typecheck`, `npm run build`, Playwright screenshot sweep
  over every screen × width × orientation + 130% font scale, and scripted edge-case checks
  (denied permissions, empty storage, long names, 10k+ files, Back key, rotation, scan cancel).

## What will NOT be claimed

- Real-device behaviour (permissions dialogs, battery, real uninstall) is validated only in CI
  emulator-free builds and code review here; it will be listed as untested in the final report.
- Space Map "drives" beyond primary shared storage where the device only exposes one volume.
