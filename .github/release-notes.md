Deskshift for Windows and Apple Silicon Macs. Both installers come from the same build.

These builds are not signed with a paid certificate, so both systems warn on first launch.

**Windows**

1. Run the `.exe` installer.
2. If SmartScreen shows "Windows protected your PC", choose More info, then Run anyway.

**Mac (Apple Silicon)**

```
gh api -H 'Accept: application/vnd.github.raw' repos/chairlift-bot/deskshift/contents/install.sh | bash
```

If macOS still blocks it, open System Settings, then Privacy & Security, and choose Open Anyway.
