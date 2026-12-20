# RallyRush 6.4 Android Core
New Java Android host for the existing WebGL game. Offline asset origin, immersive landscape, lifecycle pause, renderer recovery, exit confirmation. Separate test application ID. No internet permission. Build with JDK 17, Gradle 8.9, SDK 35: `gradle :app:assembleDebug`.
Native compilation and device tests pending. Existing game assets retained. See ASSET-LICENSES.md.

The two largest original textures are stored as numbered .part files in GitHub to respect transfer limits. The Actions workflow concatenates and verifies them before compilation. For a local clone, use the same commands in the workflow (or restore the originals from the source ZIP).
