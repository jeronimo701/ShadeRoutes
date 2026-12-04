# ShadeRoutes

Offline, shadow-aware map and route viewer for Android. See ASSET-NOTICES.md for third-party terms and publication caveats.

## Stable 1.0.0

Open Search or A to B directly on the map header. Search is fully offline: named streets and places, OSM addresses where available in the current map, bundled demo names, coordinates and supported full OpenStreetMap, Google Maps and 2GIS links. Short redirect links and global online address search are not supported. Search and A/B are also available on the lower Flex deck. Display, saved areas, and demo locations are in Settings; Demo places stays above About.

Fresh source build on Windows: install JDK 17, Python 3, Gradle 8.11.1 on PATH (or set SHADE_GRADLE_WRAPPER), Android SDK platform 35 and Android build-tools 35.0.0. Set ANDROID_HOME if the SDK is not in the default AndroidSdk directory. Run:

    .\build-adaptive.ps1 -Unsigned -OnlineDependencies

The two unsigned APKs are under out/adaptive-release; remove -OnlineDependencies for subsequent cached builds. For installation, sign with your own key. A self-built APK cannot update an official APK without the original signing identity. Original signing keys are not included. Review ASSET-NOTICES.md before public redistribution.
