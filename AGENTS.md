# Visto contributor notes

- Use the public Obsidian Bases and workspace APIs. Keep layout, image and caption logic independent of Obsidian so it can be unit tested.
- Keep galleries read-only. Visto never writes to notes; the only config write is the one-time `imageOnly` migration.
- Keep styles scoped below `.visto-gallery` and `.visto-lightbox` and use Obsidian theme variables.
- Animations must not replay when Obsidian hides and shows a leaf. Tie them to a class that is removed once they finish (see `visto-entering`).
- A data update must not reload unchanged tiles or move the scroll position. `VistoView.rebuild` keeps tiles by content key.
- Run `npm run verify` before every release. Tag the commit with the manifest version to publish.
