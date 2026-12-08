#!/usr/bin/env bash
# Build the Android APK: the offline single-file game inside a WebView shell.
# Needs (Ubuntu/Debian): apt-get install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23
# and a JDK. Signing key: $MB_KEYSTORE (default android/machiavelli.keystore, created if missing —
# keep it safe and out of git: every future update must be signed with the same key).
#   bash scripts/build-apk.sh   →  dist/MachiavelliBourse.apk
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
AND="$ROOT/android"
OUT="$ROOT/dist"
BUILD="$OUT/apk-build"
PLATFORM="${ANDROID_JAR:-/usr/lib/android-sdk/platforms/android-23/android.jar}"
KEYSTORE="${MB_KEYSTORE:-$AND/machiavelli.keystore}"
KEYPASS="${MB_KEYPASS:-machiavelli-bourse}"
VERSION_NAME="${MB_VERSION:-$(node -p "require('$ROOT/package.json').version")}"
VERSION_CODE="${MB_VERSION_CODE:-$(git -C "$ROOT" rev-list --count HEAD 2>/dev/null || echo 1)}"

mkdir -p "$OUT"
[ -d "$BUILD" ] && find "$BUILD" -mindepth 1 -delete
mkdir -p "$BUILD/assets" "$BUILD/classes" "$BUILD/gen"

# 1) the game, as one offline HTML file
node "$ROOT/scripts/build-offline.mjs" > /dev/null
cp "$OUT/machiavelli-bourse.html" "$BUILD/assets/index.html"

# 2) manifest with the version stamped in
sed -e "s/android:versionCode=\"[0-9]*\"/android:versionCode=\"$VERSION_CODE\"/" \
    -e "s/android:versionName=\"[^\"]*\"/android:versionName=\"$VERSION_NAME\"/" \
    "$AND/AndroidManifest.xml" > "$BUILD/AndroidManifest.xml"

# 3) resources + assets → unsigned apk
aapt package -f -M "$BUILD/AndroidManifest.xml" -S "$AND/res" -A "$BUILD/assets" -I "$PLATFORM" \
  -J "$BUILD/gen" -F "$BUILD/app.unsigned.apk" --min-sdk-version 21 --target-sdk-version 34 -0 html

# 4) java → dex
javac -nowarn -Xlint:-options -source 8 -target 8 -bootclasspath "$PLATFORM" -d "$BUILD/classes" \
  $(find "$AND/src" "$BUILD/gen" -name '*.java') 2>&1 | grep -v "^Picked up" || true
(cd "$BUILD" && dalvik-exchange --dex --min-sdk-version=21 --output=classes.dex classes)
(cd "$BUILD" && aapt add app.unsigned.apk classes.dex > /dev/null)

# 5) align + sign (v1+v2+v3)
zipalign -f -p 4 "$BUILD/app.unsigned.apk" "$BUILD/app.aligned.apk"
if [ ! -f "$KEYSTORE" ]; then
  keytool -genkeypair -keystore "$KEYSTORE" -storepass "$KEYPASS" -keypass "$KEYPASS" -alias machiavelli \
    -keyalg RSA -keysize 2048 -validity 10000 -dname "CN=Machiavelli Bourse, O=Machiavelli Bourse, C=EG" 2>&1 | grep -v "^Picked up" || true
fi
apksigner sign --ks "$KEYSTORE" --ks-pass "pass:$KEYPASS" --ks-key-alias machiavelli \
  --out "$OUT/MachiavelliBourse.apk" "$BUILD/app.aligned.apk" 2>&1 | grep -v "^Picked up" || true
apksigner verify --print-certs "$OUT/MachiavelliBourse.apk" 2>&1 | grep -v "^Picked up" | head -2
echo "APK: $OUT/MachiavelliBourse.apk ($(du -k "$OUT/MachiavelliBourse.apk" | cut -f1) KB) · version $VERSION_NAME ($VERSION_CODE)"
