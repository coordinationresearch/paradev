# Paradev Fleet

This branch is [ParaDev](https://github.com/ParadevAI/Paradev) with a stage sidebar for
[Fleet](https://github.com/coordinationresearch/fleet). Fleet's stage hook files each agent session
under the stage it ended its turn in (Grill, Quick, Peek, Review, Done, Running, Later) by tagging its
workspace and renaming it with a short status tag. This branch reads those tags and names. It is one
commit on top of the upstream release tag in its message, rebuilt for each ParaDev release.

## What it adds

- **Stage folders.** In every project the stage folders take one order (Pinned, Quick, Grill, Peek,
  Review, Done, Running, Later, Standby), your own folders follow in drag order, and empty folders stay
  hidden except during a drag. In the folders that ask you something, rows marked 🚨 or ⭐ go first,
  then the longest wait. A folder over 10 rows shows the first 10 and "Show N more".
- **Counts that stay when closed.** Each project row shows its counts by stage ("✋2 🔥1 👀3"), and
  each folder header its row count.
- **Tighter rows.** 22px rows, the stage hook's tag drawn apart from the name so a narrow row cuts the
  name and never the tag, and the host glyph only for a machine that doesn't answer.
- **A four-session grid.** ⌘⇧F opens `/fleet`: four live terminals from any host, the sessions that
  need you first. ⌘1 to ⌘4 focus a tile, ⌘Return opens its workspace, ⌘⇧X skips it until its stage
  changes. A tile you're reading holds its place.
- **Closing a session lands on the row beside it** in the sidebar's shown order.
- **A named build beside the official app.** Built with `SUPERSET_WORKSPACE_NAME=fleet`, it gets its own
  profile, data folder, icon and link scheme, serves the official app's local host instead of an empty
  one of its own, takes `paradev://` links, shows no notification banners, and never auto-updates (the
  update feed serves the official app). Sidebar cards that don't need action (promos, release notes,
  hiring) are hidden.

The fork's code lives in `apps/desktop/src/renderer/routes/_authenticated/_dashboard/fleet/` and
`apps/desktop/src/main/lib/named-install/`. Upstream files carry one to three lines each, marked
`Fleet:` or listed in `fleet/utils/touchpoints/touchpoints.test.ts`, which fails when a merge drops one.

## Build

Follow upstream's `DEVELOPMENT.md` to install, then from `apps/desktop`:

```sh
export SUPERSET_WORKSPACE_NAME=fleet DESKTOP_DISPLAY_NAME="Paradev Fleet" NODE_ENV=production
export DESKTOP_NOTIFICATIONS_PORT=51841 CSC_IDENTITY_AUTO_DISCOVERY=false
bun run generate:icons && bun run generate:routes && bun run compile:app
bun run package -- --publish never --config electron-builder.fleet.ts --arm64
```

The app lands in `release/mac-arm64/Paradev Fleet.app`, ad-hoc signed. Set `FLEET_APP_ID` for your own
bundle id, and sign it with your own identity if you want macOS to keep its permissions across builds.

## Check

```sh
cd apps/desktop
bun run typecheck
bun test src/renderer/routes/_authenticated/_dashboard/fleet src/main/lib/named-install
```

## License

MIT, as upstream: see `LICENSE.md`.
