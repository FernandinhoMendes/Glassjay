# Glassjay

Glassjay is an **unofficial, modified version of [Grayjay Desktop](https://grayjay.app/desktop/)**
with a liquid-glass look. It is not made, supported or endorsed by FUTO.

Grayjay is made by FUTO Holdings, Inc. and is licensed under the
[Source First License 1.1](LICENSE.md). Glassjay keeps that licence unchanged:
it may only be used and shared **free of charge, for non-commercial purposes**,
and its payment features (Buy Grayjay) work as they do in Grayjay. If you find
Grayjay useful, please support FUTO by buying it.

FUTO's original readme is in [README.Grayjay.md](README.Grayjay.md). Every change made in
Glassjay is listed in [MODIFIED.md](MODIFIED.md).

> [!NOTE]
> **Made with very heavy AI help.** Nearly all of Glassjay's changes (code, styling,
> logo, build scripts and this readme) were written with an AI coding assistant,
> directed and tested by a human. Expect rough edges, and please report anything
> that breaks.
>
> **A personal project first and foremost.** Glassjay is made for my own use and
> shared in case others like it. Don't expect frequent updates.

## Support

<p>
  <a href="https://pay.futo.org/api/PaymentPortal?product=grayjay"><img src="https://img.shields.io/badge/Buy_Grayjay-support_FUTO-2D63ED?style=for-the-badge" alt="Buy Grayjay: support FUTO" height="40"></a>
  &nbsp;
  <a href="https://buymeacoffee.com/fernandinhomendes"><img src="https://cdn.buymeacoffee.com/buttons/v2/default-yellow.png" alt="Buy me a coffee" height="40"></a>
</p>

1. **Grayjay first:** Glassjay only exists because of FUTO's work. If you'd like to support
   anyone, please [buy Grayjay from FUTO](https://pay.futo.org/api/PaymentPortal?product=grayjay)
   first.
2. **Glassjay:** if you also want to support Glassjay's own changes, you can
   [buy me a coffee](https://buymeacoffee.com/fernandinhomendes). It's entirely optional;
   Glassjay stays free.

## Screenshots

![Glassjay with the glass look (Dark theme)](docs/screenshots/glass-dark.jpg)

| AMOLED | Classic | Light |
|---|---|---|
| ![AMOLED theme](docs/screenshots/amoled.jpg) | ![Classic theme](docs/screenshots/classic.jpg) | ![Light theme](docs/screenshots/light.jpg) |

| Floating-pill navigation | TV layout |
|---|---|
| ![Floating pill navigation](docs/screenshots/floating-pill.jpg) | ![TV layout](docs/screenshots/tv-layout.jpg) |

| Tabs in the sidebar | Copy link and Open in new tab |
|---|---|
| ![Tabs in the sidebar](docs/screenshots/tabs.jpg) | ![Video menu with Copy link](docs/screenshots/copy-link.jpg) |

| Video page | Appearance settings |
|---|---|
| ![Video page](docs/screenshots/video-page.jpg) | ![Appearance settings](docs/screenshots/appearance-settings.jpg) |

Thumbnails and videos in the screenshots belong to their creators.

## What's different

- A liquid-glass look, with Appearance settings: accent colour, glass clarity, outlines,
  what sits behind the glass, sidebar or floating-pill navigation, and AMOLED, Classic
  and Light themes.
- Tabs in the sidebar or top bar.
- A modified version of Grayjay's TV layout.
- Smooth spring scrolling, and lighter thumbnails for smoother pages.
- Copy link in every video menu.
- Portuguese and Spanish translations of the interface.
- Its own name, logo and data folder, so it can sit next to an official Grayjay install.

Full list of changes: [MODIFIED.md](MODIFIED.md).

Plugins are not modified: Glassjay uses the same sources as Grayjay.

## Install (Windows)

Download `Glassjay-<version>-Setup-x64.exe` from Releases and run it. It installs for your
user only, into `%LOCALAPPDATA%\Programs\Glassjay`, and keeps its data in that folder.

## Updates

When FUTO releases a new Grayjay version, Glassjay offers to update. The update is built on
your own computer: it downloads the new official source from FUTO, applies the Glassjay
changes on top and builds it. The first time, it also downloads Node.js and the .NET 8 SDK
(about 300 MB) into `%USERPROFILE%\.gjg`. If the changes don't fit the new version, nothing
is changed.

## Building

Needs git, Node.js, the .NET 8 SDK, Inno Setup 6+ and a MinGit folder (portable git, shipped
inside the app for the updater).

```powershell
cd Grayjay.Desktop.Web; npm install; cd ..
powershell -ExecutionPolicy Bypass -File Glassjay.Build\build-installer.ps1 -MinGit <MinGit folder>
```

The installer lands in `Glassjay.Build\Output`. The update patch is made from the commits
between the `glass-base` tag (the official Grayjay release Glassjay is based on) and `main`.

The window minimum-size helper (`Grayjay.Desktop.CEF\GlassNative\glassminsize.dll`) is
prebuilt; `GlassNative\build.ps1` rebuilds it with the Visual Studio C++ build tools.
