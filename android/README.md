# NEXORA Native Android App (`com.nexora.social`)

Native Kotlin + Jetpack Compose Android client wired to Firebase project `nexora-fcae5`, sharing the same Firestore collections (`profiles`, `users`, `posts`, `friendships`, `friendRequests`, `conversations`, `messages`, `usernames`) and Purple/Pink/Orange/White branding as the NEXORA web app.

## Setup Before Building

1. Download `google-services.json` from Firebase Console:
   - Project: `nexora-fcae5` -> **Project settings** -> **Add app** -> **Android** (`com.nexora.social`).
   - Place `google-services.json` at `android/app/google-services.json`.
   - Enable Email/Password, Google Sign-In (with your debug/release SHA-1 & SHA-256), and Phone OTP in Firebase Authentication.

2. Open the `android/` directory in Android Studio (Ladybug or newer) with JDK 17.

## Build Debug / Release APK & Play Store AAB

Generate a debug APK (for testing on device):

```bash
./gradlew assembleDebug
```

Generate a signed release APK (`NEXORA-release.apk`) and Play Store App Bundle (`.aab`):

```bash
export NEXORA_KEYSTORE_PATH=/path/to/nexora-upload-key.jks
export NEXORA_KEYSTORE_PASSWORD=your_store_password
export NEXORA_KEY_ALIAS=nexora
export NEXORA_KEY_PASSWORD=your_key_password

./gradlew assembleRelease
./gradlew bundleRelease
```

Outputs:
- APK: `android/app/build/outputs/apk/release/app-release.apk`
- AAB: `android/app/build/outputs/bundle/release/app-release.aab`
