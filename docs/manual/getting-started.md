# Getting Started

[Back to manual index](index.md)

Ambit is a local-first desktop app for organizing large AI-generated image libraries. The public beta is currently distributed as Windows builds through GitHub Releases.

## Install The Public Beta

1. Open the Ambit [GitHub Releases](https://github.com/AsuraAce/ambit/releases) page.
2. Download the Windows setup installer ending in `-setup.exe`.
3. Run the installer and launch Ambit.

You do not need Node.js, pnpm, Rust, Tauri, or VS Code unless you want to build Ambit from source.

## First Launch

On first launch, Ambit shows an onboarding wizard. The wizard introduces:

- integrations for InvokeAI, ComfyUI, and SD WebUI style output folders
- optional local AI features, powered by an AI server on your own computer
- local-first privacy behavior
- content masking for prompts containing configured keywords

You can skip optional integrations and AI setup during onboarding and configure them later from Settings. Enabling AI during onboarding needs no key or account; pick your local AI server and models later in **Settings > Intelligence**. After setup, you can reopen the guide from **Help & Guide > Setup Guide** without resetting your existing preferences. Close or press Escape to discard unsaved guide changes; changes made directly in linked Settings pages are saved when you make them.

After setup, Ambit opens the library. Existing images appear immediately. If an import is still running, the empty library shows its current progress until the first images arrive. If the library is empty and idle, use **Import Images** to connect a generator, add a folder, or select individual files.

```mermaid
flowchart TD
    A["Install Ambit"] --> B["Launch app"]
    B --> C["Complete onboarding"]
    C --> D["Open library"]
    D --> E{"Library state"}
    E -->|Images available| F["Browse, search, and inspect metadata"]
    E -->|Import running| G["Show import progress"]
    G --> F
    E -->|Empty and idle| H["Choose how to add images"]
    H --> I["Scan and catalog images"]
    I --> F
```

## Main Areas

The main Ambit workspace has a left sidebar, a library area, and an optional filter panel.

- Grid View shows image thumbnails for everyday browsing.
- Timeline View groups browsing around image time.
- Statistics shows library-level summaries.
- Maintenance helps resolve missing files, duplicates, removed items, and other cleanup tasks.
- Filters opens the library filter panel.
- Settings opens preferences and integrations.
- Help opens keyboard shortcuts, search syntax, and the reusable setup guide.

## What Ambit Stores

Ambit keeps source image files where they already are. It stores a local catalog, metadata, thumbnails, settings, and optional integration configuration so the app can search and maintain the library quickly.

On Windows, the installer folder is only where the Ambit application is installed. The library catalog database is application data and lives under Local AppData, normally `%LOCALAPPDATA%\io.github.asuraace.ambit\images.db`. Installing Ambit to another folder or drive does not move the library database.

AI features use a local OpenAI-compatible server, such as LM Studio (`http://localhost:1234/v1`) or Ollama (`http://localhost:11434/v1`). Ambit stores only the server URL and model names in its settings. No API key or online account is needed.

## Next Step

After first launch, continue with [Adding Folders](adding-folders.md).
