import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { marked } from 'marked';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const POSTS_DIR = path.join(ROOT, 'posts');
const IDENTITY_DIR = path.join(ROOT, 'identity');
const DIST_DIR = path.join(ROOT, 'dist');
const MEDIA_DIR = path.join(DIST_DIR, 'media');
const OG_DIR = path.join(DIST_DIR, 'og');

const SITE_URL = 'https://benlackey.com';
const SITE_TITLE = 'Ben Lackey';
const SITE_DESCRIPTION = 'The Wide Open Web (WOW) feed for Ben Lackey.';
const REPO_URL = 'https://github.com/benofben/benlackey';
const REPO_BRANCH = 'master';

marked.setOptions({
  gfm: true,
  breaks: false,
});

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeXml(str) {
  return escapeHtml(str).replace(/'/g, '&apos;');
}

function cleanExcerpt(text, maxLen = 190) {
  const clean = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (clean.length <= maxLen) return clean;
  const cut = clean.slice(0, maxLen).replace(/\s+\S*$/, '').replace(/[,;:\-]+$/, '');
  return `${cut}…`;
}

function wrapText(text, maxChars, maxLines) {
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  for (const word of words) {
    const next = cur ? `${cur} ${word}` : word;
    if (next.length > maxChars && cur) {
      lines.push(cur);
      cur = word;
      if (lines.length === maxLines) break;
    } else {
      cur = next;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  if (lines.length === maxLines && words.join(' ').length > lines.join(' ').length) {
    lines[maxLines - 1] = lines[maxLines - 1].replace(/[.,;:\s]+$/, '') + '…';
  }
  return lines;
}

async function makeCircularAvatar(avatarPath, size) {
  const mask = Buffer.from(
    `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`
  );
  return sharp(avatarPath)
    .rotate()
    .resize(size, size, { fit: 'cover' })
    .composite([{ input: mask, blend: 'dest-in' }])
    .png()
    .toBuffer();
}

async function generateTextOgCard({ outFile, avatarBuf, title, subtitle, excerpt }) {
  const W = 1200;
  const H = 630;
  const titleLines = wrapText(title, 28, 3);
  const excerptLines = excerpt ? wrapText(excerpt, 64, 3) : [];

  const FONT = "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Liberation Sans', 'DejaVu Sans', Helvetica, Arial, sans-serif";
  const titleStartY = 235;
  const titleLineHeight = 68;
  const titleSvg = titleLines
    .map(
      (line, i) =>
        `<text x="80" y="${titleStartY + i * titleLineHeight}" font-family="${FONT}" font-size="56" font-weight="700" fill="#edf2f7">${escapeXml(line)}</text>`
    )
    .join('\n');

  const excerptStartY = titleStartY + titleLines.length * titleLineHeight + 28;
  const excerptSvg = excerptLines
    .map(
      (line, i) =>
        `<text x="80" y="${excerptStartY + i * 38}" font-family="${FONT}" font-size="27" font-weight="400" fill="#94a3b8">${escapeXml(line)}</text>`
    )
    .join('\n');

  const svg = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#141e30"/>
        <stop offset="100%" stop-color="#0a0f18"/>
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#bg)"/>
    <rect x="0" y="0" width="1200" height="8" fill="#6ee7b7"/>
    <rect x="44" y="44" width="1112" height="542" rx="20" fill="#111927" stroke="rgba(255,255,255,0.09)" stroke-width="2"/>
    <text x="182" y="114" font-family="${FONT}" font-size="28" font-weight="700" fill="#edf2f7">Ben Lackey</text>
    <text x="182" y="148" font-family="${FONT}" font-size="21" font-weight="500" fill="#6ee7b7">${escapeXml(subtitle)}</text>
    ${titleSvg}
    ${excerptSvg}
  </svg>`);

  const composites = avatarBuf ? [{ input: avatarBuf, left: 80, top: 82 }] : [];
  await sharp(svg)
    .composite(composites)
    .jpeg({ quality: 88, mozjpeg: true })
    .toFile(outFile);
}

async function generateImageOgCard(srcImgPath, outFile) {
  await sharp(srcImgPath)
    .rotate()
    .resize(1200, 630, {
      fit: 'contain',
      background: { r: 12, g: 17, b: 27, alpha: 1 },
    })
    .jpeg({ quality: 86, mozjpeg: true })
    .toFile(outFile);
}

function encodeGithubPath(p) {
  return p
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

function formatDateShort(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function formatDateLong(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function getGitDate(relPath) {
  try {
    const out = execFileSync('git', ['log', '-1', '--format=%cI', '--', relPath], {
      cwd: ROOT,
      encoding: 'utf8',
    }).trim();
    if (out) return out;
  } catch {
    // ignore
  }
  return new Date().toISOString();
}

function slugify(str) {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

async function processImage(srcPath, outDir, filename) {
  fs.mkdirSync(outDir, { recursive: true });
  const ext = path.extname(filename).toLowerCase();
  if (ext === '.gif') {
    const dest = path.join(outDir, filename);
    fs.copyFileSync(srcPath, dest);
    return filename;
  }
  const outName = `${path.parse(filename).name}.webp`;
  const dest = path.join(outDir, outName);
  try {
    await sharp(srcPath)
      .rotate()
      .resize({ width: 1400, withoutEnlargement: true })
      .webp({ quality: 84 })
      .toFile(dest);
    return outName;
  } catch {
    const fallback = path.join(outDir, filename);
    fs.copyFileSync(srcPath, fallback);
    return filename;
  }
}

async function loadIdentity() {
  const readmePath = path.join(IDENTITY_DIR, 'README.md');
  const raw = fs.existsSync(readmePath) ? fs.readFileSync(readmePath, 'utf8') : '';

  let avatarWebUrl = '/identity/benlackey.jpg';
  const avatarSrc = path.join(IDENTITY_DIR, 'benlackey.jpg');
  if (fs.existsSync(avatarSrc)) {
    fs.mkdirSync(path.join(DIST_DIR, 'identity'), { recursive: true });
    fs.copyFileSync(avatarSrc, path.join(DIST_DIR, 'identity', 'benlackey.jpg'));
    const webpName = await processImage(avatarSrc, MEDIA_DIR, 'avatar.jpg');
    avatarWebUrl = `/media/${encodeURIComponent(webpName)}`;
  }

  // Extract bio paragraphs and social links from identity/README.md
  const lines = raw.split(/\r?\n/);
  const bioLines = [];
  const links = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (trimmed.startsWith('#')) continue;
    if (/^!\[.*\]\(.*\)$/.test(trimmed)) continue;
    const linkMatch = trimmed.match(/^[-*]\s+\[([^\]]+)\]\(([^)]+)\)/);
    if (linkMatch) {
      const label = linkMatch[1].trim();
      const href = linkMatch[2].trim();
      if (label.toLowerCase() !== 'website') {
        links.push({ label, href });
      }
      continue;
    }
    bioLines.push(trimmed);
  }

  return {
    avatarUrl: avatarWebUrl,
    ogImageUrl: `${SITE_URL}/identity/benlackey.jpg`,
    bioHtml: bioLines.map((p) => `<p>${marked.parseInline(p)}</p>`).join('\n'),
    links,
  };
}

async function loadPosts() {
  if (!fs.existsSync(POSTS_DIR)) return [];
  const entries = fs
    .readdirSync(POSTS_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'));

  const usedSlugs = new Set();
  const posts = [];

  for (const dir of entries) {
    const folderName = dir.name;
    const postDir = path.join(POSTS_DIR, folderName);
    const dirFiles = fs.readdirSync(postDir).filter((f) => !f.startsWith('.'));
    const readmeName = dirFiles.find((f) => /^readme(\.(md|markdown))?$/i.test(f));
    if (!readmeName) continue;

    const rawMd = fs.readFileSync(path.join(postDir, readmeName), 'utf8');

    // Date priority: <!-- date: ISO --> > YYMMDD folder prefix > git commit date
    let dateIso = null;
    const dateComment = rawMd.match(/<!--\s*date:\s*([^\s>]+)\s*-->/i);
    if (dateComment) {
      dateIso = dateComment[1];
    } else {
      const prefix = folderName.match(/^(\d{2})(\d{2})(\d{2})\b/);
      if (prefix) {
        dateIso = `20${prefix[1]}-${prefix[2]}-${prefix[3]}T12:00:00Z`;
      } else {
        dateIso = getGitDate(path.join('posts', folderName, readmeName));
      }
    }

    let md = rawMd.replace(/<!--\s*date:[\s\S]*?-->\s*/i, '').trim();

    // Extract title from leading H1 or folder name, stripping leading "YYMMDD - "
    let title = folderName.replace(/^\d{6}\s*-\s*/, '').trim();
    const h1Match = md.match(/^#\s+(.+?)\s*(?:\r?\n|$)/);
    if (h1Match) {
      const rawH1 = h1Match[1].trim();
      title = rawH1.replace(/^\d{6}\s*-\s*/, '').trim() || rawH1;
      md = md.slice(h1Match[0].length).trim();
    }

    // Build URL-safe unique slug
    let baseSlug = slugify(folderName) || 'post';
    let slug = baseSlug;
    let n = 2;
    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${n++}`;
    }
    usedSlugs.add(slug);

    // Optimize local images in post directory
    const imgFiles = dirFiles
      .filter((f) => /\.(png|jpe?g|webp|gif)$/i.test(f))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    const outPostMediaDir = path.join(MEDIA_DIR, slug);
    const imageMap = new Map();
    const allImageUrls = [];

    for (const imgFile of imgFiles) {
      const outName = await processImage(path.join(postDir, imgFile), outPostMediaDir, imgFile);
      const webUrl = `/media/${slug}/${encodeURIComponent(outName)}`;
      imageMap.set(imgFile, webUrl);
      imageMap.set(imgFile.toLowerCase(), webUrl);
      allImageUrls.push(webUrl);
    }

    const resolveLocalImg = (ref) => {
      const clean = decodeURIComponent(ref.trim()).replace(/^\.\//, '');
      return imageMap.get(clean) || imageMap.get(clean.toLowerCase()) || null;
    };

    // Detect standalone HTML <p><img ...></p> or standalone Markdown ![](...) blocks at the end
    // vs inline images interleaved with text.
    const referencedUrls = new Set();
    const galleryImages = [];

    // First pass: collect trailing standalone image lines into a clean gallery grid
    const rawLines = md.split(/\r?\n/);
    let endIdx = rawLines.length - 1;
    const trailingImgs = [];
    while (endIdx >= 0) {
      const trimmed = rawLines[endIdx].trim();
      if (!trimmed) {
        endIdx--;
        continue;
      }
      const mdImgMatch = trimmed.match(/^!\[([^\]]*)\]\(([^)]+)\)$/);
      const htmlImgMatch = trimmed.match(/^<p>\s*<img\s+[^>]*src=["']([^"']+)["'][^>]*>\s*<\/p>$/i);
      if (mdImgMatch) {
        const mapped = resolveLocalImg(mdImgMatch[2]);
        if (mapped) {
          trailingImgs.unshift({ src: mapped, alt: mdImgMatch[1] || title });
          referencedUrls.add(mapped);
          endIdx--;
          continue;
        }
      } else if (htmlImgMatch) {
        const mapped = resolveLocalImg(htmlImgMatch[1]);
        if (mapped) {
          const altM = trimmed.match(/alt=["']([^"']*)["']/i);
          trailingImgs.unshift({ src: mapped, alt: altM ? altM[1] : title });
          referencedUrls.add(mapped);
          endIdx--;
          continue;
        }
      }
      break;
    }

    // Only move trailing images to the gallery grid when there are 2+ images in a row
    // (or 1 trailing image at the end of a short post)
    let bodyMd;
    if (trailingImgs.length >= 2) {
      galleryImages.push(...trailingImgs);
      bodyMd = rawLines.slice(0, endIdx + 1).join('\n').trim();
    } else {
      referencedUrls.clear();
      bodyMd = md;
    }

    // Rewrite remaining inline Markdown and HTML image references to optimized /media/<slug>/...
    bodyMd = bodyMd.replace(/!\[([^\]]*)\]\((?!https?:\/\/|\/|data:)([^)]+)\)/g, (m, alt, ref) => {
      const mapped = resolveLocalImg(ref);
      if (!mapped) return m;
      referencedUrls.add(mapped);
      return `![${alt}](${mapped})`;
    });

    bodyMd = bodyMd.replace(
      /<img\b([^>]*?)src=["'](?!https?:\/\/|\/|data:)([^"']+)["']([^>]*?)>/gi,
      (m, before, ref, after) => {
        const mapped = resolveLocalImg(ref);
        if (!mapped) return m;
        referencedUrls.add(mapped);
        // Strip fixed width/height attributes so CSS handles responsive sizing cleanly
        const cleanBefore = before.replace(/\s*(width|height)=["'][^"']*["']/gi, '');
        const cleanAfter = after.replace(/\s*(width|height)=["'][^"']*["']/gi, '');
        return `<img${cleanBefore}src="${mapped}"${cleanAfter} loading="lazy">`;
      }
    );

    // Any image files in the folder that were never referenced in README.md go into the gallery
    for (const url of allImageUrls) {
      if (!referencedUrls.has(url)) {
        galleryImages.push({ src: url, alt: title });
      }
    }

    let bodyHtml = bodyMd ? marked.parse(bodyMd) : '';
    // Add loading="lazy" and lightbox trigger class to inline rendered images
    bodyHtml = bodyHtml.replace(/<img\b(?![^>]*loading=)/gi, '<img loading="lazy" ');

    const excerpt = cleanExcerpt(
      bodyMd
        .replace(/<[^>]+>/g, ' ')
        .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[*_`>#]/g, ''),
      190
    );

    posts.push({
      slug,
      folderName,
      title,
      date: dateIso,
      dateShort: formatDateShort(dateIso),
      dateLong: formatDateLong(dateIso),
      bodyHtml,
      galleryImages,
      firstImage: allImageUrls[0] || null,
      firstImageSrcPath: imgFiles[0] ? path.join(postDir, imgFiles[0]) : null,
      excerpt,
      url: `/posts/${slug}/`,
      githubUrl: `${REPO_URL}/tree/${REPO_BRANCH}/posts/${encodeGithubPath(folderName)}`,
    });
  }

  posts.sort((a, b) => b.date.localeCompare(a.date));
  return posts;
}

const CSS = `:root {
  --bg-canvas: #0c111b;
  --bg-surface: #131b2b;
  --bg-surface-hover: #182236;
  --bg-banner: linear-gradient(180deg, #141e30 0%, #0c111b 100%);
  --border-subtle: rgba(255, 255, 255, 0.08);
  --border-strong: rgba(255, 255, 255, 0.16);
  --text-primary: #edf2f7;
  --text-secondary: #a0aec0;
  --text-muted: #718096;
  --accent: #6ee7b7;
  --accent-dim: rgba(110, 231, 183, 0.14);
  --radius-sm: 8px;
  --radius-md: 12px;
  --shadow-panel: 0 8px 28px rgba(0, 0, 0, 0.35);
}

*, *::before, *::after {
  box-sizing: border-box;
}

html, body {
  margin: 0;
  padding: 0;
  max-width: 100%;
  overflow-x: clip;
  background: var(--bg-canvas);
  color: var(--text-primary);
  font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
  line-height: 1.6;
  -webkit-font-smoothing: antialiased;
}

a {
  color: var(--accent);
  text-decoration: none;
}

a:hover {
  text-decoration: underline;
}

.site-header {
  position: sticky;
  top: 0;
  z-index: 50;
  background: rgba(12, 17, 27, 0.86);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid var(--border-subtle);
}

.site-header-inner {
  max-width: 820px;
  margin: 0 auto;
  padding: 12px 20px;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
}

.brand {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  color: var(--text-primary);
  font-weight: 700;
  font-size: 1rem;
  letter-spacing: -0.01em;
}

.brand:hover {
  text-decoration: none;
  color: var(--accent);
}

.brand-avatar {
  width: 30px;
  height: 30px;
  border-radius: 999px;
  object-fit: cover;
  border: 1px solid var(--border-strong);
}

.nav-links {
  display: flex;
  align-items: center;
  gap: 6px;
}

.nav-link {
  color: var(--text-secondary);
  font-size: 0.88rem;
  font-weight: 500;
  padding: 6px 11px;
  border-radius: var(--radius-sm);
  transition: background 0.15s ease, color 0.15s ease;
}

.nav-link:hover, .nav-link.active {
  color: var(--text-primary);
  background: rgba(255, 255, 255, 0.06);
  text-decoration: none;
}

.banner {
  background: var(--bg-banner);
  border-bottom: 1px solid var(--border-subtle);
}

.banner-inner {
  max-width: 820px;
  margin: 0 auto;
  padding: 32px 20px 28px;
}

.identity-row {
  display: flex;
  align-items: flex-start;
  gap: 20px;
}

.identity-row > div {
  min-width: 0;
}

.identity-avatar {
  width: 84px;
  height: 84px;
  border-radius: 999px;
  object-fit: cover;
  border: 2px solid var(--border-strong);
  flex-shrink: 0;
}

.identity-title {
  margin: 0 0 6px;
  font-size: 1.65rem;
  line-height: 1.2;
  letter-spacing: -0.02em;
}

.identity-meta {
  margin: 0 0 12px;
  font-size: 0.86rem;
  color: var(--text-muted);
}

.identity-bio {
  font-size: 0.94rem;
  color: var(--text-secondary);
}

.identity-bio p {
  margin: 0 0 8px;
}

.identity-bio p:last-child {
  margin-bottom: 0;
}

.social-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-top: 14px;
}

.social-pill {
  font-size: 0.78rem;
  color: var(--text-secondary);
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--border-subtle);
  padding: 4px 10px;
  border-radius: 999px;
  transition: border-color 0.15s ease, color 0.15s ease;
}

.social-pill:hover {
  border-color: var(--accent);
  color: var(--accent);
  text-decoration: none;
}

.post-banner-inner {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 16px;
  flex-wrap: wrap;
}

.post-badge {
  display: inline-block;
  font-size: 0.72rem;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--accent);
  background: var(--accent-dim);
  padding: 3px 8px;
  border-radius: 6px;
  margin-bottom: 10px;
}

.post-banner-title {
  margin: 0 0 8px;
  font-size: 1.7rem;
  line-height: 1.25;
  letter-spacing: -0.02em;
}

.post-banner-actions {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  padding-top: 4px;
}

.btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.84rem;
  font-weight: 500;
  padding: 7px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-primary);
  cursor: pointer;
  transition: border-color 0.15s ease, background 0.15s ease;
}

.btn:hover {
  border-color: var(--accent);
  background: rgba(255, 255, 255, 0.07);
  text-decoration: none;
}

.container {
  max-width: 820px;
  margin: 0 auto;
  padding: 24px 20px 64px;
}

.feed-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 20px;
  flex-wrap: wrap;
}

.feed-search-wrap {
  position: relative;
  flex: 1;
  min-width: 220px;
}

.feed-search-icon {
  position: absolute;
  left: 12px;
  top: 50%;
  transform: translateY(-50%);
  color: var(--text-muted);
  pointer-events: none;
}

.feed-search-input {
  width: 100%;
  padding: 10px 36px 10px 36px;
  border-radius: var(--radius-md);
  border: 1px solid var(--border-subtle);
  background: var(--bg-surface);
  color: var(--text-primary);
  font-size: 0.92rem;
}

.feed-search-input::placeholder {
  color: var(--text-muted);
}

.feed-search-input:focus {
  outline: none;
  border-color: var(--accent);
}

.feed-search-clear {
  position: absolute;
  right: 8px;
  top: 50%;
  transform: translateY(-50%);
  background: transparent;
  border: none;
  color: var(--text-muted);
  cursor: pointer;
  padding: 4px 6px;
  font-size: 1rem;
  display: none;
  align-items: center;
  justify-content: center;
}

.feed-search-clear.visible {
  display: inline-flex;
}

.feed-list {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.feed-card {
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  padding: 22px 24px;
  box-shadow: var(--shadow-panel);
  min-width: 0;
  max-width: 100%;
  overflow-wrap: break-word;
}

.feed-card[hidden] {
  display: none;
}

.feed-card-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 8px;
}

.feed-card-meta {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 0.82rem;
  color: var(--text-muted);
}

.feed-github-link {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 0.8rem;
  color: var(--text-muted);
}

.feed-github-link:hover {
  color: var(--accent);
  text-decoration: none;
}

.feed-card-title {
  margin: 0 0 12px;
  font-size: 1.32rem;
  line-height: 1.3;
  letter-spacing: -0.01em;
}

.feed-card-title a {
  color: var(--text-primary);
}

.feed-card-title a:hover {
  color: var(--accent);
  text-decoration: none;
}

.prose {
  font-size: 0.97rem;
  line-height: 1.7;
  color: #dbe4f0;
  min-width: 0;
  overflow-wrap: anywhere;
}

.prose > *:first-child {
  margin-top: 0;
}

.prose > *:last-child {
  margin-bottom: 0;
}

.prose h2, .prose h3, .prose h4 {
  color: var(--text-primary);
  margin: 1.3em 0 0.5em;
  line-height: 1.3;
}

.prose p {
  margin: 0 0 1em;
}

.prose ul, .prose ol {
  margin: 0 0 1em;
  padding-left: 1.4em;
}

.prose li {
  margin-bottom: 0.35em;
}

.prose blockquote {
  margin: 1em 0;
  padding: 0.5em 1em;
  border-left: 3px solid var(--accent);
  background: rgba(255, 255, 255, 0.03);
  color: var(--text-secondary);
  border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
}

.prose code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 0.88em;
  background: rgba(255, 255, 255, 0.07);
  padding: 2px 5px;
  border-radius: 4px;
}

.prose pre {
  background: #080d16;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  padding: 14px 16px;
  overflow-x: auto;
}

.prose pre code {
  background: none;
  padding: 0;
}

.prose img {
  display: block;
  max-width: 100%;
  height: auto;
  max-height: 540px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-subtle);
  margin: 14px 0;
  cursor: zoom-in;
}

.prose iframe, .prose video, .prose embed, .prose object {
  display: block;
  max-width: 100%;
}

.prose table {
  display: block;
  max-width: 100%;
  overflow-x: auto;
}

.prose a {
  word-break: break-word;
}

.prose hr {
  border: none;
  border-top: 1px solid var(--border-subtle);
  margin: 1.5em 0;
}

.feed-media-grid {
  display: grid;
  gap: 10px;
  margin-top: 16px;
}

.feed-media-single {
  grid-template-columns: 1fr;
}

.feed-media-two {
  grid-template-columns: repeat(2, 1fr);
}

.feed-media-multi {
  grid-template-columns: repeat(auto-fill, minmax(190px, 1fr));
}

.feed-media-thumb {
  display: block;
  padding: 0;
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  overflow: hidden;
  background: var(--bg-canvas);
  cursor: zoom-in;
  transition: transform 0.15s ease, border-color 0.15s ease;
}

.feed-media-thumb:hover {
  border-color: var(--accent);
  transform: translateY(-1px);
}

.feed-media-thumb img {
  display: block;
  width: 100%;
  height: auto;
  max-height: 540px;
  object-fit: contain;
}

.feed-media-multi .feed-media-thumb img,
.feed-media-two .feed-media-thumb img {
  aspect-ratio: 4 / 3;
  object-fit: cover;
}

.archive-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.archive-item {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  padding: 12px 16px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  transition: border-color 0.15s ease;
}

.archive-item[hidden] {
  display: none;
}

.archive-item:hover {
  border-color: var(--accent);
}

.archive-title {
  font-weight: 600;
  color: var(--text-primary);
}

.archive-title:hover {
  color: var(--accent);
  text-decoration: none;
}

.archive-date {
  font-size: 0.82rem;
  color: var(--text-muted);
  white-space: nowrap;
}

.feed-post-nav {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 14px;
  margin-top: 24px;
}

.feed-nav-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  transition: border-color 0.15s ease;
}

.feed-nav-card:hover {
  border-color: var(--accent);
  text-decoration: none;
}

.feed-nav-card-next {
  text-align: right;
  align-items: flex-end;
}

.feed-nav-label {
  font-size: 0.76rem;
  color: var(--text-muted);
  text-transform: uppercase;
  letter-spacing: 0.05em;
}

.feed-nav-title {
  font-weight: 600;
  font-size: 0.94rem;
}

.feed-lightbox {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(6, 8, 14, 0.9);
  display: none;
  align-items: center;
  justify-content: center;
  padding: 24px;
  cursor: zoom-out;
}

.feed-lightbox.open {
  display: flex;
}

.feed-lightbox-img {
  max-width: min(94vw, 1280px);
  max-height: 90vh;
  border-radius: var(--radius-sm);
  box-shadow: 0 20px 60px rgba(0, 0, 0, 0.65);
  cursor: default;
}

.feed-lightbox-close {
  position: fixed;
  top: 18px;
  right: 18px;
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.22);
  color: #fff;
  width: 40px;
  height: 40px;
  border-radius: 999px;
  font-size: 1.25rem;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
}

.feed-lightbox-nav {
  position: fixed;
  top: 50%;
  transform: translateY(-50%);
  background: rgba(255, 255, 255, 0.12);
  border: 1px solid rgba(255, 255, 255, 0.22);
  color: #fff;
  width: 44px;
  height: 44px;
  border-radius: 999px;
  font-size: 1.5rem;
  line-height: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  user-select: none;
}

.feed-lightbox-nav:hover, .feed-lightbox-close:hover {
  background: rgba(255, 255, 255, 0.24);
}

.feed-lightbox-prev {
  left: 18px;
}

.feed-lightbox-next {
  right: 18px;
}

.feed-lightbox-nav[hidden], .feed-lightbox-counter[hidden] {
  display: none;
}

.feed-lightbox-counter {
  position: fixed;
  bottom: 18px;
  left: 50%;
  transform: translateX(-50%);
  background: rgba(0, 0, 0, 0.6);
  border: 1px solid rgba(255, 255, 255, 0.16);
  color: #e2e8f0;
  font-size: 0.82rem;
  padding: 4px 12px;
  border-radius: 999px;
  pointer-events: none;
}

.site-footer {
  border-top: 1px solid var(--border-subtle);
  padding: 24px 20px;
  text-align: center;
  font-size: 0.82rem;
  color: var(--text-muted);
}

.empty-state {
  text-align: center;
  padding: 40px 24px;
  color: var(--text-secondary);
}

@media (max-width: 640px) {
  .site-header-inner {
    padding: 10px 14px;
    gap: 8px;
  }
  .brand {
    font-size: 0.92rem;
    gap: 8px;
  }
  .nav-links {
    gap: 2px;
  }
  .nav-link {
    font-size: 0.82rem;
    padding: 5px 7px;
  }
  .banner-inner {
    padding: 22px 14px 20px;
  }
  .container {
    padding: 18px 14px 48px;
  }
  .identity-row {
    flex-direction: column;
    gap: 14px;
  }
  .identity-avatar {
    width: 68px;
    height: 68px;
  }
  .feed-card {
    padding: 18px 16px;
  }
  .feed-media-two {
    grid-template-columns: 1fr;
  }
  .feed-post-nav {
    grid-template-columns: 1fr;
  }
  .archive-item {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }
}
`;

const CLIENT_JS = `(() => {
  // Lightbox for gallery thumbs and inline prose images with keyboard & button navigation
  const lightbox = document.getElementById('lightbox');
  const lightboxImg = document.getElementById('lightboxImg');
  const lightboxClose = document.getElementById('lightboxClose');
  const lightboxPrev = document.getElementById('lightboxPrev');
  const lightboxNext = document.getElementById('lightboxNext');
  const lightboxCounter = document.getElementById('lightboxCounter');

  let gallery = [];
  let currentIndex = 0;

  function showSlide(idx) {
    if (!gallery.length || !lightboxImg) return;
    currentIndex = (idx + gallery.length) % gallery.length;
    const item = gallery[currentIndex];
    lightboxImg.src = item.src;
    lightboxImg.alt = item.alt || '';
    const multi = gallery.length > 1;
    if (lightboxPrev) lightboxPrev.hidden = !multi;
    if (lightboxNext) lightboxNext.hidden = !multi;
    if (lightboxCounter) {
      lightboxCounter.hidden = !multi;
      lightboxCounter.textContent = (currentIndex + 1) + ' / ' + gallery.length;
    }
  }

  function openLightbox(clickedImg) {
    if (!lightbox || !lightboxImg || !clickedImg) return;
    const scope = clickedImg.closest('.feed-card') || document;
    const imgs = Array.from(scope.querySelectorAll('.prose img, .feed-media-thumb img'));
    gallery = imgs.map((img) => ({ src: img.src, alt: img.alt || '' }));
    const idx = Math.max(0, imgs.indexOf(clickedImg));
    showSlide(idx);
    lightbox.classList.add('open');
    document.body.style.overflow = 'hidden';
  }

  function closeLightbox() {
    if (!lightbox) return;
    lightbox.classList.remove('open');
    document.body.style.overflow = '';
  }

  document.addEventListener('click', (e) => {
    const thumb = e.target.closest('.feed-media-thumb');
    if (thumb) {
      const img = thumb.querySelector('img');
      if (img) openLightbox(img);
      return;
    }
    const proseImg = e.target.closest('.prose img');
    if (proseImg) {
      openLightbox(proseImg);
    }
  });

  if (lightbox) {
    lightbox.addEventListener('click', (e) => {
      if (e.target === lightbox) closeLightbox();
    });
    let touchStartX = null;
    lightbox.addEventListener('touchstart', (e) => {
      if (e.touches.length === 1) touchStartX = e.touches[0].clientX;
    }, { passive: true });
    lightbox.addEventListener('touchend', (e) => {
      if (touchStartX === null || gallery.length <= 1) return;
      const dx = e.changedTouches[0].clientX - touchStartX;
      touchStartX = null;
      if (Math.abs(dx) > 40) {
        showSlide(currentIndex + (dx < 0 ? 1 : -1));
      }
    }, { passive: true });
  }
  if (lightboxClose) lightboxClose.addEventListener('click', closeLightbox);
  if (lightboxPrev) {
    lightboxPrev.addEventListener('click', (e) => {
      e.stopPropagation();
      showSlide(currentIndex - 1);
    });
  }
  if (lightboxNext) {
    lightboxNext.addEventListener('click', (e) => {
      e.stopPropagation();
      showSlide(currentIndex + 1);
    });
  }
  document.addEventListener('keydown', (e) => {
    if (!lightbox || !lightbox.classList.contains('open')) return;
    if (e.key === 'Escape') {
      closeLightbox();
    } else if (e.key === 'ArrowRight' && gallery.length > 1) {
      e.preventDefault();
      showSlide(currentIndex + 1);
    } else if (e.key === 'ArrowLeft' && gallery.length > 1) {
      e.preventDefault();
      showSlide(currentIndex - 1);
    }
  });

  // Live filter on feed and archive pages
  const input = document.getElementById('feedSearch');
  const clearBtn = document.getElementById('feedSearchClear');
  const emptyEl = document.getElementById('feedEmpty');
  const emptyQueryEl = document.getElementById('feedEmptyQuery');

  if (input) {
    const items = Array.from(document.querySelectorAll('[data-filterable]')).map((el) => ({
      el,
      haystack: (el.textContent || '').toLowerCase(),
    }));

    function applyFilter() {
      const raw = input.value;
      const q = raw.trim().toLowerCase();
      let shown = 0;
      for (const item of items) {
        const match = !q || item.haystack.includes(q);
        item.el.hidden = !match;
        if (match) shown++;
      }
      if (clearBtn) clearBtn.classList.toggle('visible', raw.length > 0);
      if (emptyEl) emptyEl.hidden = shown > 0;
      if (emptyQueryEl) emptyQueryEl.textContent = raw;
    }

    input.addEventListener('input', applyFilter);
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        input.value = '';
        applyFilter();
        input.focus();
      });
    }
  }
})();
`;

const CALENDAR_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;
const EXTERNAL_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>`;
const SEARCH_SVG = `<svg class="feed-search-icon" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>`;

function renderGallery(images, postTitle) {
  if (!images || images.length === 0) return '';
  const gridClass =
    images.length === 1
      ? 'feed-media-grid feed-media-single'
      : images.length === 2
        ? 'feed-media-grid feed-media-two'
        : 'feed-media-grid feed-media-multi';

  const thumbs = images
    .map(
      (img, i) => `
      <button type="button" class="feed-media-thumb" aria-label="View image ${i + 1}">
        <img src="${escapeHtml(img.src)}" alt="${escapeHtml(img.alt || `${postTitle} — image ${i + 1}`)}" loading="lazy" />
      </button>`
    )
    .join('');

  return `<div class="${gridClass}">${thumbs}</div>`;
}

function renderLayout({
  title,
  ogTitle = '',
  description,
  url,
  image,
  ogType = 'website',
  publishedTime = '',
  activeNav,
  identity,
  body,
}) {
  const safeTitle = escapeHtml(title);
  const safeOgTitle = escapeHtml(ogTitle || title);
  const safeDesc = escapeHtml(description);
  const safeUrl = escapeHtml(url);
  const safeImg = escapeHtml(image || `${SITE_URL}/og/home.jpg`);

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTitle}</title>
  <meta name="description" content="${safeDesc}" />
  <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png" />
  <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" />
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
  <link rel="canonical" href="${safeUrl}" />
  <link rel="alternate" type="application/rss+xml" title="${escapeHtml(SITE_TITLE)} RSS" href="/rss.xml" />
  <meta property="og:type" content="${escapeHtml(ogType)}" />
  <meta property="og:site_name" content="${escapeHtml(SITE_TITLE)}" />
  <meta property="og:title" content="${safeOgTitle}" />
  <meta property="og:description" content="${safeDesc}" />
  <meta property="og:url" content="${safeUrl}" />
  <meta property="og:image" content="${safeImg}" />
  <meta property="og:image:type" content="image/jpeg" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta property="og:image:alt" content="${safeOgTitle}" />${
    publishedTime ? `\n  <meta property="article:published_time" content="${escapeHtml(publishedTime)}" />` : ''
  }
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${safeOgTitle}" />
  <meta name="twitter:description" content="${safeDesc}" />
  <meta name="twitter:image" content="${safeImg}" />
  <link rel="stylesheet" href="/styles.css" />
</head>
<body>
  <header class="site-header">
    <div class="site-header-inner">
      <a href="/" class="brand">
        <img src="${escapeHtml(identity.avatarUrl)}" alt="Ben Lackey" class="brand-avatar" />
        <span>benlackey.com</span>
      </a>
      <nav class="nav-links" aria-label="Main navigation">
        <a href="/" class="nav-link${activeNav === 'feed' ? ' active' : ''}">Feed</a>
        <a href="/posts/" class="nav-link${activeNav === 'archive' ? ' active' : ''}">Archive</a>
        <a href="/rss.xml" class="nav-link">RSS</a>
        <a href="${REPO_URL}" target="_blank" rel="noreferrer" class="nav-link">GitHub</a>
      </nav>
    </div>
  </header>

  <main>
    ${body}
  </main>

  <footer class="site-footer">
    Open GitHub feed in <a href="https://wideopenweb.com/" target="_blank" rel="noreferrer">Wide Open Web</a> format ·
    <a href="${REPO_URL}" target="_blank" rel="noreferrer">benofben/benlackey</a> ·
    <a href="/rss.xml">RSS</a>
  </footer>

  <div id="lightbox" class="feed-lightbox" role="dialog" aria-modal="true" aria-label="Image preview">
    <button id="lightboxClose" type="button" class="feed-lightbox-close" aria-label="Close image">&times;</button>
    <button id="lightboxPrev" type="button" class="feed-lightbox-nav feed-lightbox-prev" aria-label="Previous image" hidden>&lsaquo;</button>
    <img id="lightboxImg" src="" alt="" class="feed-lightbox-img" />
    <button id="lightboxNext" type="button" class="feed-lightbox-nav feed-lightbox-next" aria-label="Next image" hidden>&rsaquo;</button>
    <div id="lightboxCounter" class="feed-lightbox-counter" hidden></div>
  </div>

  <script src="/app.js" defer></script>
</body>
</html>
`;
}

function renderFeedPage(posts, identity) {
  const socialPills = identity.links
    .map(
      (l) =>
        `<a href="${escapeHtml(l.href)}" target="_blank" rel="noreferrer" class="social-pill">${escapeHtml(l.label)}</a>`
    )
    .join('\n');

  const cards = posts
    .map(
      (post) => `
    <article class="feed-card" data-filterable>
      <header class="feed-card-header">
        <div class="feed-card-meta">
          ${CALENDAR_SVG}
          <time datetime="${escapeHtml(post.date)}">${escapeHtml(post.dateShort)}</time>
        </div>
        <a href="${escapeHtml(post.githubUrl)}" target="_blank" rel="noreferrer" class="feed-github-link" title="View source on GitHub">
          GitHub ${EXTERNAL_SVG}
        </a>
      </header>
      <h2 class="feed-card-title"><a href="${escapeHtml(post.url)}">${escapeHtml(post.title)}</a></h2>
      ${post.bodyHtml ? `<div class="prose">${post.bodyHtml}</div>` : ''}
      ${renderGallery(post.galleryImages, post.title)}
    </article>`
    )
    .join('\n');

  const body = `
  <section class="banner">
    <div class="banner-inner">
      <div class="identity-row">
        <img src="${escapeHtml(identity.avatarUrl)}" alt="Ben Lackey" class="identity-avatar" />
        <div>
          <h1 class="identity-title">Ben Lackey</h1>
          <p class="identity-meta">${posts.length} posts · Open GitHub feed in <a href="https://wideopenweb.com/" target="_blank" rel="noreferrer">Wide Open Web</a> format</p>
          <div class="identity-bio">${identity.bioHtml}</div>
          <div class="social-pills">${socialPills}</div>
        </div>
      </div>
    </div>
  </section>

  <div class="container">
    <div class="feed-toolbar">
      <div class="feed-search-wrap">
        ${SEARCH_SVG}
        <input id="feedSearch" type="text" class="feed-search-input" placeholder="Filter posts…" aria-label="Filter posts" />
        <button id="feedSearchClear" type="button" class="feed-search-clear" aria-label="Clear filter">&times;</button>
      </div>
    </div>

    <div class="feed-list">
      ${cards}
      <div id="feedEmpty" class="feed-card empty-state" hidden>
        No posts match "<span id="feedEmptyQuery"></span>".
      </div>
    </div>
  </div>`;

  return renderLayout({
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
    url: `${SITE_URL}/`,
    image: `${SITE_URL}/og/home.jpg`,
    activeNav: 'feed',
    identity,
    body,
  });
}

function renderArchivePage(posts, identity) {
  const items = posts
    .map(
      (post) => `
    <li class="archive-item" data-filterable>
      <a href="${escapeHtml(post.url)}" class="archive-title">${escapeHtml(post.title)}</a>
      <time class="archive-date" datetime="${escapeHtml(post.date)}">${escapeHtml(post.dateShort)}</time>
    </li>`
    )
    .join('\n');

  const body = `
  <section class="banner">
    <div class="banner-inner">
      <div class="post-banner-inner">
        <div>
          <div class="post-badge">ARCHIVE</div>
          <h1 class="post-banner-title">All Posts</h1>
          <p class="identity-meta" style="margin:0">${posts.length} posts ordered newest first</p>
        </div>
        <div class="post-banner-actions">
          <a href="/" class="btn">&larr; Back to Feed</a>
        </div>
      </div>
    </div>
  </section>

  <div class="container">
    <div class="feed-toolbar">
      <div class="feed-search-wrap">
        ${SEARCH_SVG}
        <input id="feedSearch" type="text" class="feed-search-input" placeholder="Filter titles…" aria-label="Filter post titles" />
        <button id="feedSearchClear" type="button" class="feed-search-clear" aria-label="Clear filter">&times;</button>
      </div>
    </div>

    <ul class="archive-list">
      ${items}
    </ul>
    <div id="feedEmpty" class="feed-card empty-state" style="margin-top:16px" hidden>
      No posts match "<span id="feedEmptyQuery"></span>".
    </div>
  </div>`;

  return renderLayout({
    title: `Archive — ${SITE_TITLE}`,
    description: `All ${posts.length} posts on benlackey.com.`,
    url: `${SITE_URL}/posts/`,
    image: `${SITE_URL}/og/home.jpg`,
    activeNav: 'archive',
    identity,
    body,
  });
}

function renderPostPage(post, newerPost, olderPost, identity) {
  const body = `
  <section class="banner">
    <div class="banner-inner">
      <div class="post-banner-inner">
        <div>
          <div class="post-badge">POST</div>
          <h1 class="post-banner-title">${escapeHtml(post.title)}</h1>
          <p class="identity-meta" style="margin:0;display:flex;align-items:center;gap:6px">
            ${CALENDAR_SVG}
            <time datetime="${escapeHtml(post.date)}">${escapeHtml(post.dateLong)}</time>
          </p>
        </div>
        <div class="post-banner-actions">
          <a href="/" class="btn">&larr; Feed</a>
          <a href="${escapeHtml(post.githubUrl)}" target="_blank" rel="noreferrer" class="btn">GitHub ${EXTERNAL_SVG}</a>
        </div>
      </div>
    </div>
  </section>

  <div class="container">
    <article class="feed-card">
      ${post.bodyHtml ? `<div class="prose">${post.bodyHtml}</div>` : ''}
      ${renderGallery(post.galleryImages, post.title)}
    </article>

    <nav class="feed-post-nav" aria-label="Adjacent posts">
      ${
        newerPost
          ? `<a href="${escapeHtml(newerPost.url)}" class="feed-nav-card">
               <span class="feed-nav-label">&larr; Newer</span>
               <span class="feed-nav-title">${escapeHtml(newerPost.title)}</span>
             </a>`
          : '<div></div>'
      }
      ${
        olderPost
          ? `<a href="${escapeHtml(olderPost.url)}" class="feed-nav-card feed-nav-card-next">
               <span class="feed-nav-label">Older &rarr;</span>
               <span class="feed-nav-title">${escapeHtml(olderPost.title)}</span>
             </a>`
          : '<div></div>'
      }
    </nav>
  </div>`;

  return renderLayout({
    title: `${post.title} — ${SITE_TITLE}`,
    ogTitle: post.title,
    description: post.excerpt || `${post.title} — ${SITE_TITLE}`,
    url: `${SITE_URL}${post.url}`,
    image: `${SITE_URL}/og/${post.slug}.jpg`,
    ogType: 'article',
    publishedTime: post.date,
    activeNav: '',
    identity,
    body,
  });
}

function render404Page(posts, identity) {
  // Map legacy /<folderName>, /<title-slug>, and /posts/<title-slug> URLs to current /posts/<slug>/ URLs
  const legacyMap = {};
  for (const post of posts) {
    legacyMap[post.folderName.toLowerCase()] = post.url;
    legacyMap[post.slug.toLowerCase()] = post.url;
    const strippedFolder = post.folderName.replace(/^\d{6}\s*-\s*/, '').trim();
    const strippedSlug = slugify(strippedFolder);
    if (strippedFolder) legacyMap[strippedFolder.toLowerCase()] = post.url;
    if (strippedSlug) {
      legacyMap[strippedSlug] = post.url;
      legacyMap[`posts/${strippedSlug}`] = post.url;
    }
  }

  const body = `
  <div class="container" style="padding-top:48px">
    <div class="feed-card empty-state">
      <h1 style="margin-top:0">Page not found</h1>
      <p>That post doesn't exist or was moved.</p>
      <a href="/" class="btn">&larr; Back to Feed</a>
    </div>
  </div>
  <script>
    (function () {
      var map = ${JSON.stringify(legacyMap)};
      var raw = decodeURIComponent(location.pathname.replace(/^\\/+|\\/+$/g, '')).toLowerCase();
      if (map[raw]) {
        location.replace(map[raw]);
      }
    })();
  </script>`;

  return renderLayout({
    title: `Not Found — ${SITE_TITLE}`,
    description: SITE_DESCRIPTION,
    url: `${SITE_URL}/`,
    image: identity.ogImageUrl,
    activeNav: '',
    identity,
    body,
  });
}

function renderRss(posts) {
  const items = posts
    .slice(0, 30)
    .map((post) => {
      const pubDate = new Date(post.date).toUTCString();
      const link = `${SITE_URL}${post.url}`;
      return `    <item>
      <title>${escapeXml(post.title)}</title>
      <link>${escapeXml(link)}</link>
      <guid isPermaLink="true">${escapeXml(link)}</guid>
      <pubDate>${escapeXml(pubDate)}</pubDate>
      <description>${escapeXml(post.excerpt || post.title)}</description>
    </item>`;
    })
    .join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${escapeXml(SITE_TITLE)}</title>
    <link>${SITE_URL}/</link>
    <description>${escapeXml(SITE_DESCRIPTION)}</description>
    <language>en-us</language>
    <atom:link href="${SITE_URL}/rss.xml" rel="self" type="application/rss+xml" />
${items}
  </channel>
</rss>
`;
}

async function main() {
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });

  // Copy CNAME for GitHub Pages custom domain
  const cnamePath = path.join(ROOT, 'CNAME');
  if (fs.existsSync(cnamePath)) {
    fs.copyFileSync(cnamePath, path.join(DIST_DIR, 'CNAME'));
  }

  const identity = await loadIdentity();
  const posts = await loadPosts();

  // Generate circular headshot favicons & 1200x630 JPEG Open Graph social preview cards
  fs.mkdirSync(OG_DIR, { recursive: true });
  const avatarSrc = path.join(IDENTITY_DIR, 'benlackey.jpg');
  const avatarBuf = fs.existsSync(avatarSrc) ? await makeCircularAvatar(avatarSrc, 84) : null;
  if (fs.existsSync(avatarSrc)) {
    fs.writeFileSync(path.join(DIST_DIR, 'favicon-32.png'), await makeCircularAvatar(avatarSrc, 32));
    fs.writeFileSync(path.join(DIST_DIR, 'favicon-192.png'), await makeCircularAvatar(avatarSrc, 192));
    fs.writeFileSync(path.join(DIST_DIR, 'apple-touch-icon.png'), await makeCircularAvatar(avatarSrc, 180));
  }

  await generateTextOgCard({
    outFile: path.join(OG_DIR, 'home.jpg'),
    avatarBuf,
    title: 'benlackey.com',
    subtitle: `${posts.length} posts · Wide Open Web feed`,
    excerpt: SITE_DESCRIPTION,
  });

  for (const post of posts) {
    const ogOut = path.join(OG_DIR, `${post.slug}.jpg`);
    if (post.firstImageSrcPath && fs.existsSync(post.firstImageSrcPath)) {
      try {
        await generateImageOgCard(post.firstImageSrcPath, ogOut);
        continue;
      } catch {
        // fall back to text card if image conversion fails
      }
    }
    await generateTextOgCard({
      outFile: ogOut,
      avatarBuf,
      title: post.title,
      subtitle: `benlackey.com · ${post.dateShort}`,
      excerpt: post.excerpt,
    });
  }

  // Write static assets
  fs.writeFileSync(path.join(DIST_DIR, 'styles.css'), CSS);
  fs.writeFileSync(path.join(DIST_DIR, 'app.js'), CLIENT_JS);

  // Write main feed page
  fs.writeFileSync(path.join(DIST_DIR, 'index.html'), renderFeedPage(posts, identity));

  // Write archive page (/posts/index.html)
  const postsDistDir = path.join(DIST_DIR, 'posts');
  fs.mkdirSync(postsDistDir, { recursive: true });
  fs.writeFileSync(path.join(postsDistDir, 'index.html'), renderArchivePage(posts, identity));

  // Write individual post pages (/posts/<slug>/index.html)
  for (let i = 0; i < posts.length; i++) {
    const post = posts[i];
    const newerPost = i > 0 ? posts[i - 1] : null;
    const olderPost = i < posts.length - 1 ? posts[i + 1] : null;
    const postOutDir = path.join(postsDistDir, post.slug);
    fs.mkdirSync(postOutDir, { recursive: true });
    fs.writeFileSync(
      path.join(postOutDir, 'index.html'),
      renderPostPage(post, newerPost, olderPost, identity)
    );
  }

  // Write 404.html (with legacy /<folderName> redirects) and RSS feed
  fs.writeFileSync(path.join(DIST_DIR, '404.html'), render404Page(posts, identity));
  fs.writeFileSync(path.join(DIST_DIR, 'rss.xml'), renderRss(posts));

  console.log(`Built benlackey.com static site: ${posts.length} posts rendered into dist/`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
