Deskshift for Windows and Apple Silicon Macs. Both installers come from the same build.

These builds are not signed with a paid certificate, so both systems warn on first launch.

**Windows**

1. Run the `.exe` installer.
2. If SmartScreen shows "Windows protected your PC", choose More info, then Run anyway.

**Mac (Apple Silicon)**

```
gh release download --repo chairlift-bot/deskshift --pattern '*.dmg' --output /tmp/Deskshift.dmg --clobber && hdiutil attach -nobrowse -quiet -mountpoint /tmp/deskshift-dmg /tmp/Deskshift.dmg && (pkill -x deskshift || true) && rm -rf /Applications/Deskshift.app && cp -R /tmp/deskshift-dmg/Deskshift.app /Applications/ && hdiutil detach -quiet /tmp/deskshift-dmg && xattr -dr com.apple.quarantine /Applications/Deskshift.app && open /Applications/Deskshift.app
```

If macOS still blocks it, open System Settings, then Privacy & Security, and choose Open Anyway.
