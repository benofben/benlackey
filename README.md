# benlackey

The rendered version of this page is available at [benlackey.com](https://benlackey.com). This is a [Wide Open Web (WOW)](https://wideopenweb.com/) repo.

## Post Format

Each post lives in its own folder under `posts/` named `YYMMDD - Title` containing a `README.md` and any local images:

- Optional `<!-- date: YYYY-MM-DDTHH:MM:SS-08:00 -->` comment at the top for exact publication timestamps.
- Leading `# Title` heading.
- **Photo posts:** Export photos as JPEGs resized to max `2000px` (`quality: 85`), and list them at the bottom as standalone Markdown image lines (`![](IMG_xxxx.jpeg)`). The static build automatically converts them to WebP and renders them in a responsive grid with keyboard/swipe lightbox navigation.
- Pushing to `master` builds and deploys `benlackey.com` automatically via GitHub Actions.
