import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { marked } from 'marked';
import sharp from 'sharp';

const ROOT = path.resolve(import.meta.dirname, '..');
const POSTS_DIR = path.join(ROOT, 'posts');
const REPLIES_DIR = path.join(ROOT, 'replies');
const IDENTITY_DIR = path.join(ROOT, 'identity');
const DIST_DIR = path.join(ROOT, 'dist');
const MEDIA_DIR = path.join(DIST_DIR, 'media');
const OG_DIR = path.join(DIST_DIR, 'og');

const SITE_URL = 'https://benlackey.com';
const SITE_TITLE = 'Ben Lackey';
const SITE_DESCRIPTION = 'The Wide Open Web (WOW) feed for Ben Lackey.';
const REPO_URL = 'https://github.com/benofben/benlackey';
const REPO_RAW_BASE = 'https://raw.githubusercontent.com/benofben/benlackey/master';
const REPO_BRANCH = 'master';
const WOWA_ISSUER = 'https://auth.wideopenweb.com';
const COMMENTS_API = 'https://wow-comments.wowa-authentication.workers.dev';
const WOWI_APP_URL = 'https://wideopenweb.com/identity/';
const POSTS_PER_PAGE = 30;
const BESPOKE_OG_LIMIT = 80;
const LOCAL_MEDIA_POST_LIMIT = 150;
const DIRECT_COPY_MAX_BYTES = 450 * 1024;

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

async function generateTextOgCard({ outFile, bgPath, avatarBuf, title, subtitle, excerpt }) {
  const W = 1200;
  const H = 630;
  const titleLines = wrapText(title, 28, 3);
  const excerptLines = excerpt ? wrapText(excerpt, 64, 3) : [];

  const FONT =
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Liberation Sans', 'DejaVu Sans', Helvetica, Arial, sans-serif";
  const titleStartY = 235;
  const titleLineHeight = 68;
  const titleSvg = titleLines
    .map(
      (line, i) =>
        `<text x="80" y="${titleStartY + i * titleLineHeight}" font-family="${FONT}" font-size="56" font-weight="700" fill="#f7fafc">${escapeXml(line)}</text>`
    )
    .join('\n');

  const excerptStartY = titleStartY + titleLines.length * titleLineHeight + 28;
  const excerptSvg = excerptLines
    .map(
      (line, i) =>
        `<text x="80" y="${excerptStartY + i * 38}" font-family="${FONT}" font-size="27" font-weight="400" fill="#cbd5e1">${escapeXml(line)}</text>`
    )
    .join('\n');

  const hasBg = bgPath && fs.existsSync(bgPath);
  const svg = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#141e30"/>
        <stop offset="100%" stop-color="#0a0f18"/>
      </linearGradient>
    </defs>
    ${hasBg ? '' : '<rect width="100%" height="100%" fill="url(#bg)"/>'}
    <rect x="0" y="0" width="1200" height="6" fill="#6ee7b7"/>
    <rect x="44" y="44" width="1112" height="542" rx="20" fill="${hasBg ? 'rgba(15, 14, 26, 0.74)' : '#111927'}" stroke="rgba(230, 220, 200, 0.22)" stroke-width="2"/>
    <text x="182" y="114" font-family="${FONT}" font-size="28" font-weight="700" fill="#f7fafc">Ben Lackey</text>
    <text x="182" y="148" font-family="${FONT}" font-size="21" font-weight="500" fill="#6ee7b7">${escapeXml(subtitle)}</text>
    ${titleSvg}
    ${excerptSvg}
  </svg>`);

  if (hasBg) {
    const composites = [{ input: svg, left: 0, top: 0 }];
    if (avatarBuf) composites.push({ input: avatarBuf, left: 80, top: 82 });
    await sharp(bgPath)
      .resize(W, H, { fit: 'cover', position: 'center' })
      .composite(composites)
      .jpeg({ quality: 88, mozjpeg: true })
      .toFile(outFile);
  } else {
    const composites = avatarBuf ? [{ input: avatarBuf, left: 80, top: 82 }] : [];
    await sharp(svg).composite(composites).jpeg({ quality: 88, mozjpeg: true }).toFile(outFile);
  }
}

async function generateHomeOgCard({ outFile, bgPath, avatarPath, postCount }) {
  const W = 1200;
  const H = 630;
  const FONT =
    "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Liberation Sans', 'DejaVu Sans', Helvetica, Arial, sans-serif";

  const avatarSize = 112;
  const avatarBuf = avatarPath && fs.existsSync(avatarPath) ? await makeCircularAvatar(avatarPath, avatarSize) : null;

  const overlaySvg = Buffer.from(`<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="scrim" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#0b0914" stop-opacity="0.05"/>
        <stop offset="48%" stop-color="#0b0914" stop-opacity="0.18"/>
        <stop offset="100%" stop-color="#0b0914" stop-opacity="0.88"/>
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" fill="url(#scrim)"/>
    <rect x="0" y="0" width="1200" height="6" fill="#6ee7b7"/>
    <circle cx="${72 + avatarSize / 2}" cy="${472 + avatarSize / 2}" r="${avatarSize / 2 + 4}" fill="none" stroke="rgba(230, 220, 200, 0.85)" stroke-width="3"/>
    <text x="212" y="520" font-family="${FONT}" font-size="56" font-weight="800" fill="#f7fafc" letter-spacing="-0.5">Ben Lackey</text>
    <text x="214" y="564" font-family="${FONT}" font-size="27" font-weight="600" fill="#6ee7b7">benlackey.com</text>
    <text x="424" y="564" font-family="${FONT}" font-size="24" font-weight="400" fill="#cbd5e1">·  ${escapeXml(postCount.toLocaleString())} posts · Wide Open Web</text>
  </svg>`);

  const composites = [{ input: overlaySvg, left: 0, top: 0 }];
  if (avatarBuf) {
    composites.push({ input: avatarBuf, left: 72, top: 472 });
  }

  await sharp(bgPath)
    .resize(W, H, { fit: 'cover', position: 'center' })
    .composite(composites)
    .jpeg({ quality: 88, mozjpeg: true })
    .toFile(outFile);
}

async function generateImageOgCard(srcImgPath, outFile) {
  const W = 1200;
  const H = 630;
  const fg = await sharp(srcImgPath)
    .rotate()
    .resize(W, H, { fit: 'inside', withoutEnlargement: false })
    .toBuffer();
  const fgMeta = await sharp(fg).metadata();

  // If the photo already fills 1200x630 closely, output directly; otherwise composite over a soft blurred backdrop (no black pillarbox bars!)
  if (fgMeta.width >= W - 8 && fgMeta.height >= H - 8) {
    await sharp(fg).jpeg({ quality: 86, mozjpeg: true }).toFile(outFile);
    return;
  }

  await sharp(srcImgPath)
    .rotate()
    .resize(W, H, { fit: 'cover', position: 'center' })
    .blur(24)
    .modulate({ brightness: 0.55, saturation: 0.9 })
    .composite([{ input: fg, gravity: 'center' }])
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
  const stat = fs.statSync(srcPath);

  // Fast path: keep animated GIFs and already-compact JPEGs/WebPs without re-encoding
  if (ext === '.gif' || (/\.(jpe?g|webp)$/i.test(ext) && stat.size <= DIRECT_COPY_MAX_BYTES)) {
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

  fs.mkdirSync(path.join(DIST_DIR, 'identity'), { recursive: true });
  if (fs.existsSync(readmePath)) {
    fs.copyFileSync(readmePath, path.join(DIST_DIR, 'identity', 'README.md'));
  }

  let avatarWebUrl = '/identity/benlackey.jpg';
  let avatarOriginalUrl = `${SITE_URL}/identity/benlackey.jpg`;
  const avatarSrc = path.join(IDENTITY_DIR, 'benlackey.jpg');
  if (fs.existsSync(avatarSrc)) {
    fs.copyFileSync(avatarSrc, path.join(DIST_DIR, 'identity', 'benlackey.jpg'));
    const outName = 'avatar.webp';
    await sharp(avatarSrc)
      .rotate()
      .resize({ width: 256, height: 256, fit: 'cover' })
      .webp({ quality: 84 })
      .toFile(path.join(MEDIA_DIR, outName));
    avatarWebUrl = `/media/${outName}`;
  } else {
    avatarOriginalUrl = '';
  }

  const spaceBgSrc = path.join(IDENTITY_DIR, 'space-bg.jpg');
  if (fs.existsSync(spaceBgSrc)) {
    fs.copyFileSync(spaceBgSrc, path.join(MEDIA_DIR, 'space-bg.jpg'));
  }

  const lines = raw.split(/\r?\n/);
  const meta = {
    name: 'Ben Lackey',
    id: SITE_URL,
    handle: '',
    email: '',
    keys: [],
    proofs: [],
  };
  const bioLines = [];
  const links = [];
  const allLinks = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    const commentMatch = trimmed.match(/^<!--\s*([a-zA-Z0-9_-]+)\s*:\s*(.+?)\s*-->$/);
    if (commentMatch) {
      const k = commentMatch[1].toLowerCase();
      const v = commentMatch[2].trim();
      if (k === 'name') meta.name = v;
      else if (k === 'id') meta.id = v;
      else if (k === 'handle') meta.handle = v;
      else if (k === 'email') meta.email = v;
      else if (k === 'key') meta.keys.push(v);
      else if (k === 'proof') meta.proofs.push(v);
      continue;
    }
    if (trimmed.startsWith('#')) {
      if (!meta.handle) {
        meta.handle = trimmed.replace(/^#+\s*/, '').trim();
      }
      continue;
    }
    if (/^!\[.*\]\(.*\)$/.test(trimmed)) continue;
    const linkMatch = trimmed.match(/^[-*]\s+\[([^\]]+)\]\(([^)]+)\)/);
    if (linkMatch) {
      const label = linkMatch[1].trim();
      const href = linkMatch[2].trim();
      allLinks.push({ label, href });
      if (label.toLowerCase() !== 'website') {
        links.push({ label, href });
      }
      continue;
    }
    bioLines.push(trimmed);
  }

  return {
    id: meta.id,
    name: meta.name,
    handle: meta.handle || 'benlackey',
    email: meta.email,
    keys: meta.keys,
    proofs: meta.proofs,
    avatarUrl: avatarWebUrl,
    avatarOriginalUrl,
    ogImageUrl: `${SITE_URL}/og/home.jpg`,
    bioText: bioLines.join(' '),
    bioHtml: bioLines.map((p) => `<p>${marked.parseInline(p)}</p>`).join('\n'),
    links,
    allLinks,
  };
}

function escapeVCard(value) {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function renderVCard(identity) {
  const parts = (identity.name || '').trim().split(/\s+/);
  const firstName = parts[0] || '';
  const lastName = parts.length > 1 ? parts.slice(1).join(' ') : '';

  const lines = [
    'BEGIN:VCARD',
    'VERSION:4.0',
    `FN:${escapeVCard(identity.name)}`,
    `N:${escapeVCard(lastName)};${escapeVCard(firstName)};;;`,
  ];

  if (identity.handle) {
    lines.push(`NICKNAME:${escapeVCard(identity.handle)}`);
  }
  if (identity.id) {
    const cleanId = identity.id.replace(/\/+$/, '');
    lines.push(`SOURCE:${cleanId}/identity.vcf`);
    lines.push(`URL;TYPE=home:${cleanId}`);
  }
  if (identity.email) {
    lines.push(`EMAIL:${escapeVCard(identity.email)}`);
  }
  if (identity.avatarOriginalUrl) {
    lines.push(`PHOTO;MEDIATYPE=image/jpeg:${identity.avatarOriginalUrl}`);
  }
  if (identity.bioText) {
    lines.push(`NOTE:${escapeVCard(identity.bioText)}`);
  }
  for (const key of identity.keys) {
    lines.push(`KEY:${escapeVCard(key)}`);
  }
  for (const link of identity.links) {
    const type = link.label.toLowerCase().replace(/[^a-z0-9-]/g, '');
    lines.push(`URL;TYPE=${type || 'social'}:${link.href}`);
    lines.push(`X-SOCIALPROFILE;TYPE=${type || 'social'}:${link.href}`);
  }

  lines.push('END:VCARD', '');
  return lines.join('\r\n');
}

function renderWowIdentityJson(identity) {
  const doc = {
    spec: 'https://wideopenweb.com/spec#identity',
    id: identity.id,
    name: identity.name,
    handle: identity.handle,
    bio: identity.bioText,
    avatar: identity.avatarOriginalUrl || `${SITE_URL}${identity.avatarUrl}`,
    vcard: `${SITE_URL}/identity.vcf`,
    source: `${SITE_URL}/identity/README.md`,
  };
  if (identity.email) {
    doc.email = identity.email;
  }
  if (identity.proofs.length > 0) {
    doc.proofs = identity.proofs;
  }
  if (identity.keys.length > 0) {
    doc.keys = identity.keys;
  }
  doc.links = identity.allLinks.map((l) => ({ label: l.label, url: l.href }));
  return `${JSON.stringify(doc, null, 2)}\n`;
}

// Compact ISO 18004 QR Code (Byte mode, ECC Level M, Versions 1-10) SVG generator
const QR_GF_EXP = new Uint8Array(512);
const QR_GF_LOG = new Uint8Array(256);
{
  let x = 1;
  for (let i = 0; i < 255; i++) {
    QR_GF_EXP[i] = x;
    QR_GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) QR_GF_EXP[i] = QR_GF_EXP[i - 255];
}
const QR_VERSION_M = [
  null,
  [26, 10, 1, 16, 0, 0, []],
  [44, 16, 1, 28, 0, 0, [6, 18]],
  [70, 26, 1, 44, 0, 0, [6, 22]],
  [100, 18, 2, 32, 0, 0, [6, 26]],
  [134, 24, 2, 43, 0, 0, [6, 30]],
  [172, 16, 4, 27, 0, 0, [6, 34]],
  [196, 18, 4, 31, 0, 0, [6, 22, 38]],
  [242, 22, 2, 38, 2, 39, [6, 24, 42]],
  [292, 22, 3, 36, 2, 37, [6, 26, 46]],
  [346, 26, 4, 43, 1, 44, [6, 28, 50]],
];
function qrGfMul(a, b) {
  return a === 0 || b === 0 ? 0 : QR_GF_EXP[QR_GF_LOG[a] + QR_GF_LOG[b]];
}
function qrRsRemainder(data, ecCount) {
  let gen = [1];
  for (let i = 0; i < ecCount; i++) {
    const next = new Array(gen.length + 1).fill(0);
    const factor = QR_GF_EXP[i];
    for (let j = 0; j < gen.length; j++) {
      next[j] ^= gen[j];
      next[j + 1] ^= qrGfMul(gen[j], factor);
    }
    gen = next;
  }
  const res = new Uint8Array(ecCount);
  for (const b of data) {
    const factor = b ^ res[0];
    res.copyWithin(0, 1);
    res[ecCount - 1] = 0;
    for (let i = 0; i < ecCount; i++) res[i] ^= qrGfMul(gen[i + 1], factor);
  }
  return res;
}
function renderQrSvg(text) {
  const bytes = new TextEncoder().encode(String(text || ''));
  let version = 1;
  for (let v = 1; v <= 10; v++) {
    const [, , b1, d1, b2, d2] = QR_VERSION_M[v];
    const maxBytes = Math.floor(((b1 * d1 + b2 * d2) * 8 - 4 - (v < 10 ? 8 : 16)) / 8);
    if (bytes.length <= maxBytes) {
      version = v;
      break;
    }
  }
  const [, ecPerBlock, b1, d1, b2, d2, align] = QR_VERSION_M[version];
  const totalData = b1 * d1 + b2 * d2;
  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, version < 10 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);
  pushBits(0, Math.min(4, totalData * 8 - bits.length));
  while (bits.length % 8 !== 0) bits.push(0);
  const data = [];
  for (let i = 0; i < bits.length; i += 8) {
    let v = 0;
    for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
    data.push(v);
  }
  for (let p = 0; data.length < totalData; p++) data.push(p % 2 === 0 ? 0xec : 0x11);
  const blocks = [];
  const ecs = [];
  let offset = 0;
  for (let i = 0; i < b1; i++) {
    const blk = data.slice(offset, offset + d1);
    offset += d1;
    blocks.push(blk);
    ecs.push(qrRsRemainder(blk, ecPerBlock));
  }
  for (let i = 0; i < b2; i++) {
    const blk = data.slice(offset, offset + d2);
    offset += d2;
    blocks.push(blk);
    ecs.push(qrRsRemainder(blk, ecPerBlock));
  }
  const codewords = [];
  const maxD = Math.max(d1, d2);
  for (let i = 0; i < maxD; i++) for (const blk of blocks) if (i < blk.length) codewords.push(blk[i]);
  for (let i = 0; i < ecPerBlock; i++) for (const ec of ecs) codewords.push(ec[i]);
  const size = version * 4 + 17;
  const grid = Array.from({ length: size }, () => new Int8Array(size));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));
  const setFunc = (r, c, dark) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      grid[r][c] = dark ? 1 : -1;
      isFunc[r][c] = 1;
    }
  };
  const drawFinder = (tr, tc) => {
    for (let r = -1; r <= 7; r++) {
      for (let c = -1; c <= 7; c++) {
        const dark =
          r >= 0 && r <= 6 && c >= 0 && c <= 6 &&
          (r === 0 || r === 6 || c === 0 || c === 6 || (r >= 2 && r <= 4 && c >= 2 && c <= 4));
        setFunc(tr + r, tc + c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);
  for (let i = 8; i < size - 8; i++) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }
  for (const ar of align) {
    for (const ac of align) {
      if (isFunc[ar][ac]) continue;
      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) setFunc(ar + r, ac + c, Math.max(Math.abs(r), Math.abs(c)) !== 1);
      }
    }
  }
  for (let i = 0; i < 9; i++) {
    if (!isFunc[8][i]) isFunc[8][i] = 1;
    if (!isFunc[i][8]) isFunc[i][8] = 1;
  }
  for (let i = 0; i < 8; i++) {
    isFunc[8][size - 1 - i] = 1;
    isFunc[size - 1 - i][8] = 1;
  }
  setFunc(size - 8, 8, true);
  if (version >= 7) {
    let rem = version;
    for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
    const vBits = (version << 12) | rem;
    for (let i = 0; i < 18; i++) {
      const dark = Boolean((vBits >>> i) & 1);
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunc(a, b, dark);
      setFunc(b, a, dark);
    }
  }
  const bitStream = [];
  for (const cw of codewords) for (let i = 7; i >= 0; i--) bitStream.push((cw >>> i) & 1);
  let bitIdx = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    const upward = ((right + 1) & 2) === 0;
    for (let vert = 0; vert < size; vert++) {
      const r = upward ? size - 1 - vert : vert;
      for (let j = 0; j < 2; j++) {
        const c = right - j;
        if (isFunc[r][c]) continue;
        const bit = bitIdx < bitStream.length ? bitStream[bitIdx++] : 0;
        grid[r][c] = (bit ^ ((r + c) % 2 === 0 ? 1 : 0)) ? 1 : -1;
      }
    }
  }
  const formatBits = 0x5412;
  for (let i = 0; i <= 5; i++) setFunc(8, i, Boolean((formatBits >>> (14 - i)) & 1));
  setFunc(8, 7, Boolean((formatBits >>> 8) & 1));
  setFunc(8, 8, Boolean((formatBits >>> 7) & 1));
  setFunc(7, 8, Boolean((formatBits >>> 6) & 1));
  for (let i = 9; i < 15; i++) setFunc(14 - i, 8, Boolean((formatBits >>> (14 - i)) & 1));
  for (let i = 0; i < 7; i++) setFunc(size - 1 - i, 8, Boolean((formatBits >>> (14 - i)) & 1));
  for (let i = 7; i < 15; i++) setFunc(8, size - 15 + i, Boolean((formatBits >>> (14 - i)) & 1));

  const margin = 2;
  const viewSize = size + margin * 2;
  let d = '';
  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (grid[r][c] === 1) d += `M${c + margin},${r + margin}h1v1h-1z`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" role="img" aria-label="QR code for ${escapeHtml(text)}" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#ffffff"/><path d="${d}" fill="#111827"/></svg>`;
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

    let title = folderName.replace(/^\d{6}\s*-\s*/, '').trim();
    const h1Match = md.match(/^#\s+(.+?)\s*(?:\r?\n|$)/);
    if (h1Match) {
      const rawH1 = h1Match[1].trim();
      title = rawH1.replace(/^\d{6}\s*-\s*/, '').trim() || rawH1;
      md = md.slice(h1Match[0].length).trim();
    }

    let baseSlug = slugify(folderName) || 'post';
    let slug = baseSlug;
    let n = 2;
    while (usedSlugs.has(slug)) {
      slug = `${baseSlug}-${n++}`;
    }
    usedSlugs.add(slug);

    // Process local images
    const imgFiles = dirFiles
      .filter((f) => /\.(png|jpe?g|webp|gif|avif)$/i.test(f))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

    // Defer image copying until after posts are sorted newest-first so only recent posts
    // are copied into dist/media/ and older archive posts stream from raw.githubusercontent.com
    posts.push({
      slug,
      folderName,
      postDir,
      dirFiles,
      imgFiles,
      md,
      title,
      date: dateIso,
      year: new Date(dateIso).getUTCFullYear() || 2026,
      dateShort: formatDateShort(dateIso),
      dateLong: formatDateLong(dateIso),
      url: `/posts/${slug}/`,
      githubUrl: `${REPO_URL}/tree/${REPO_BRANCH}/posts/${encodeGithubPath(folderName)}`,
    });
  }

  posts.sort((a, b) => b.date.localeCompare(a.date));

  for (let idx = 0; idx < posts.length; idx++) {
    const post = posts[idx];
    const { slug, folderName, postDir, dirFiles, imgFiles, title } = post;
    let { md } = post;

    const useLocalMedia = idx < LOCAL_MEDIA_POST_LIMIT;
    const outPostMediaDir = path.join(MEDIA_DIR, slug);
    const imageMap = new Map();
    const allImageUrls = [];

    for (const imgFile of imgFiles) {
      let webUrl;
      if (useLocalMedia) {
        const outName = await processImage(path.join(postDir, imgFile), outPostMediaDir, imgFile);
        webUrl = `/media/${slug}/${encodeURIComponent(outName)}`;
      } else {
        webUrl = `${REPO_RAW_BASE}/posts/${encodeGithubPath(folderName)}/${encodeURIComponent(imgFile)}`;
      }
      imageMap.set(imgFile, webUrl);
      imageMap.set(imgFile.toLowerCase(), webUrl);
      allImageUrls.push(webUrl);
    }

    // Map local video files to raw.githubusercontent.com so dist/ stays lean
    const videoFiles = dirFiles.filter((f) => /\.(mp4|mov|m4v|webm)$/i.test(f));
    const videoMap = new Map();
    for (const vf of videoFiles) {
      const rawUrl = `${REPO_RAW_BASE}/posts/${encodeGithubPath(folderName)}/${encodeURIComponent(vf)}`;
      videoMap.set(vf, rawUrl);
      videoMap.set(vf.toLowerCase(), rawUrl);
    }

    const resolveLocalImg = (ref) => {
      const clean = decodeURIComponent(ref.trim()).replace(/^\.\//, '');
      return imageMap.get(clean) || imageMap.get(clean.toLowerCase()) || null;
    };

    const referencedUrls = new Set();
    const galleryImages = [];

    // Extract "*Originally posted on ...*" line so it always renders at the very bottom
    // (below both prose and any photo gallery) and stays out of excerpts.
    let originHtml = '';
    const originMatch = md.match(/^\*Originally posted on [^\n]+\*\s*$/m);
    if (originMatch) {
      originHtml = marked.parseInline(originMatch[0].trim());
      md = (md.slice(0, originMatch.index) + md.slice(originMatch.index + originMatch[0].length))
        .replace(/\n{3,}/g, '\n\n')
        .trim();
    }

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

    let bodyMd;
    if (trailingImgs.length >= 2) {
      galleryImages.push(...trailingImgs);
      bodyMd = rawLines.slice(0, endIdx + 1).join('\n').trim();
    } else {
      referencedUrls.clear();
      bodyMd = md;
    }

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
        const cleanBefore = before.replace(/\s*(width|height)=["'][^"']*["']/gi, '');
        const cleanAfter = after.replace(/\s*(width|height)=["'][^"']*["']/gi, '');
        return `<img${cleanBefore}src="${mapped}"${cleanAfter} loading="lazy">`;
      }
    );

    bodyMd = bodyMd.replace(
      /<video\b([^>]*?)src=["'](?!https?:\/\/|\/)([^"']+)["']([^>]*?)>/gi,
      (m, before, ref, after) => {
        const clean = decodeURIComponent(ref.trim()).replace(/^\.\//, '');
        const mapped = videoMap.get(clean) || videoMap.get(clean.toLowerCase());
        return mapped ? `<video${before}src="${mapped}"${after}>` : m;
      }
    );

    for (const url of allImageUrls) {
      if (!referencedUrls.has(url)) {
        galleryImages.push({ src: url, alt: title });
      }
    }

    let bodyHtml = bodyMd ? marked.parse(bodyMd) : '';
    bodyHtml = bodyHtml.replace(/<img\b(?![^>]*loading=)/gi, '<img loading="lazy" ');

    const excerpt = cleanExcerpt(
      bodyMd
        .replace(/<[^>]+>/g, ' ')
        .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[*_`>#]/g, ''),
      190
    );

    post.bodyHtml = bodyHtml;
    post.originHtml = originHtml;
    post.galleryImages = galleryImages;
    post.firstImage = allImageUrls[0] || null;
    post.firstImageSrcPath = imgFiles[0] ? path.join(postDir, imgFiles[0]) : null;
    post.excerpt = excerpt;
  }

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

body {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
}

.space-bg {
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100%;
  z-index: 0;
  pointer-events: none;
  background-color: #151312;
  background-image: url('/media/space-bg.jpg?v=10');
  background-repeat: repeat-y;
  background-position: center 0px;
  background-size: max(100vw, 1280px) auto;
}

main, .site-footer {
  position: relative;
  z-index: 1;
}

main {
  flex: 1;
}

.site-header {
  position: sticky;
  top: 0;
  z-index: 50;
  background: rgba(12, 17, 27, 0.82);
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
  background: rgba(14, 21, 35, 0.76);
  backdrop-filter: blur(8px);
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

.social-pill-accent {
  border-color: rgba(96, 165, 250, 0.45);
  color: var(--accent);
  background: rgba(96, 165, 250, 0.08);
  cursor: pointer;
  font-family: inherit;
}

.social-pill-accent:hover {
  background: rgba(96, 165, 250, 0.16);
}

.qr-modal {
  position: fixed;
  inset: 0;
  z-index: 1000;
  background: rgba(6, 8, 13, 0.8);
  backdrop-filter: blur(6px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
}

.qr-modal[hidden] {
  display: none;
}

.qr-modal-card {
  position: relative;
  background: var(--surface);
  border: 1px solid var(--border-strong);
  border-radius: 16px;
  padding: 24px;
  max-width: 320px;
  width: 100%;
  text-align: center;
}

.qr-modal-card h2 {
  margin: 0 0 6px;
  font-size: 1.15rem;
}

.qr-modal-card p {
  margin: 0 0 16px;
  font-size: 0.84rem;
  color: var(--text-muted);
}

.qr-modal-svg {
  width: 210px;
  height: 210px;
  margin: 0 auto 16px;
  border-radius: 12px;
  overflow: hidden;
  background: #fff;
  padding: 8px;
}

.qr-modal-svg img {
  width: 100%;
  height: 100%;
  display: block;
}

.qr-modal-close {
  position: absolute;
  top: 10px;
  right: 12px;
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 1.5rem;
  line-height: 1;
  cursor: pointer;
}

.qr-modal-close:hover {
  color: var(--text-primary);
}

.comment-user-actions {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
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
  min-width: 0;
  width: 100%;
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
  background: rgba(17, 25, 40, 0.88);
  backdrop-filter: blur(8px);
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

.search-results {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-bottom: 20px;
  min-width: 0;
  max-width: 100%;
}

.search-results[hidden] {
  display: none;
}

.search-result-item {
  display: block;
  padding: 14px 18px;
  background: rgba(17, 25, 40, 0.88);
  backdrop-filter: blur(8px);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  color: var(--text-primary);
  transition: border-color 0.15s ease;
  min-width: 0;
  max-width: 100%;
  overflow-wrap: anywhere;
}

.search-result-item:hover {
  border-color: var(--accent);
  text-decoration: none;
}

.search-result-top {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: baseline;
  margin-bottom: 4px;
  min-width: 0;
}

.search-result-title {
  font-weight: 600;
  color: var(--text-primary);
  min-width: 0;
  overflow-wrap: anywhere;
}

.search-result-excerpt {
  font-size: 0.86rem;
  color: var(--text-secondary);
  overflow-wrap: anywhere;
}

.feed-list {
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.feed-list[hidden] {
  display: none;
}

.feed-card {
  background: rgba(17, 25, 40, 0.88);
  backdrop-filter: blur(8px);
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
  border-radius: var(--radius-sm);
}

.prose video {
  max-height: 540px;
  background: #000;
  margin: 14px 0;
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

.pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 28px;
}

.pagination[hidden] {
  display: none;
}

.pagination-info {
  font-size: 0.85rem;
  color: var(--text-muted);
}

.post-origin {
  margin: 14px 0 0;
  font-size: 0.85rem;
  color: var(--text-muted);
}

.post-origin a {
  color: var(--text-secondary);
  text-decoration: underline;
  text-underline-offset: 2px;
}

.post-origin a:hover {
  color: var(--accent);
}

.feed-scroll-status {
  margin-top: 24px;
  text-align: center;
  font-size: 0.86rem;
  color: var(--text-muted);
}

.feed-scroll-status[hidden] {
  display: none;
}

.feed-sentinel {
  height: 1px;
}

.year-nav {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 20px;
}

.year-pill {
  font-size: 0.8rem;
  color: var(--text-secondary);
  background: var(--bg-surface);
  border: 1px solid var(--border-subtle);
  padding: 4px 10px;
  border-radius: 999px;
}

.year-pill:hover {
  border-color: var(--accent);
  color: var(--accent);
  text-decoration: none;
}

.archive-year-heading {
  margin: 24px 0 10px;
  font-size: 1.05rem;
  color: var(--accent);
  letter-spacing: 0.02em;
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
  padding: 10px 14px;
  background: rgba(17, 25, 40, 0.88);
  backdrop-filter: blur(8px);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
  transition: border-color 0.15s ease;
  min-width: 0;
  max-width: 100%;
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
  min-width: 0;
  overflow-wrap: anywhere;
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
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: 14px;
  margin-top: 24px;
}

.feed-nav-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 14px 16px;
  background: rgba(17, 25, 40, 0.88);
  backdrop-filter: blur(8px);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-md);
  color: var(--text-primary);
  transition: border-color 0.15s ease;
  min-width: 0;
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
  overflow-wrap: anywhere;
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
  background: rgba(12, 17, 27, 0.84);
  backdrop-filter: blur(12px);
  border-top: 1px solid var(--border-subtle);
  padding: 24px 20px;
  text-align: center;
  font-size: 0.82rem;
  color: var(--text-secondary);
}

.empty-state {
  text-align: center;
  padding: 40px 24px;
  color: var(--text-secondary);
}

/* Comments (WOW Replies) */
[hidden] {
  display: none !important;
}
.comments-section {
  margin-top: 24px;
}
.comments-header {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 12px;
  margin-bottom: 18px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border-subtle);
}
.comments-title {
  margin: 0;
  font-size: 1.05rem;
  font-weight: 700;
  color: var(--text-primary);
}
.comments-subtitle {
  font-size: 0.78rem;
  color: var(--text-muted);
}
.comments-list {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.comments-empty {
  margin: 0 0 16px;
  font-size: 0.9rem;
  color: var(--text-muted);
}
.comment-item {
  padding: 14px 16px;
  background: rgba(255, 255, 255, 0.025);
  border: 1px solid var(--border-subtle);
  border-radius: var(--radius-sm);
}
.comment-meta {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
  font-size: 0.84rem;
}
.comment-avatar {
  width: 26px;
  height: 26px;
  border-radius: 999px;
  object-fit: cover;
  border: 1px solid var(--border-subtle);
  flex-shrink: 0;
}
.comment-author {
  font-weight: 600;
  color: var(--text-primary);
}
.comment-handle {
  color: var(--text-muted);
  font-size: 0.78rem;
}
.comment-date {
  margin-left: auto;
  color: var(--text-muted);
  font-size: 0.78rem;
}
.comment-body {
  font-size: 0.94rem;
  color: var(--text-primary);
  line-height: 1.6;
}
.comment-body p {
  margin: 0 0 10px;
}
.comment-body p:last-child {
  margin-bottom: 0;
}
.comment-composer {
  margin-top: 20px;
  padding-top: 16px;
  border-top: 1px solid var(--border-subtle);
}
.comment-signin-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 12px;
}
.comment-user-bar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
  font-size: 0.84rem;
  color: var(--text-secondary);
}
.comment-user-info {
  display: flex;
  align-items: center;
  gap: 8px;
}
.comment-textarea {
  width: 100%;
  min-height: 96px;
  padding: 12px 14px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-strong);
  background: var(--bg-canvas);
  color: var(--text-primary);
  font-family: inherit;
  font-size: 0.94rem;
  line-height: 1.5;
  resize: vertical;
}
.comment-textarea:focus {
  outline: none;
  border-color: var(--accent);
}
.comment-actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  margin-top: 10px;
}
.comment-btn-primary {
  background: var(--accent);
  color: #0b1220;
  border-color: var(--accent);
  font-weight: 600;
  cursor: pointer;
}
.comment-btn-primary:hover {
  opacity: 0.92;
  text-decoration: none;
}
.comment-btn-primary:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.comment-signout {
  background: none;
  border: none;
  color: var(--text-muted);
  font-size: 0.8rem;
  cursor: pointer;
  padding: 2px 6px;
}
.comment-signout:hover {
  color: var(--text-primary);
  text-decoration: underline;
}
.comment-status {
  font-size: 0.82rem;
  color: var(--text-secondary);
}
.comment-status.error {
  color: #feb2b2;
}
.comment-status.ok {
  color: var(--accent);
}

@media (max-width: 640px) {
  body {
  min-height: 100dvh;
  display: flex;
  flex-direction: column;
}

.space-bg {
    background-size: max(100vw, 760px) auto;
  }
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
    gap: 10px;
  }
  .feed-nav-card {
    padding: 12px;
  }
  .feed-nav-title {
    font-size: 0.86rem;
  }
  .search-result-top {
    flex-direction: column;
    gap: 2px;
  }
  .archive-item {
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }
}
`;

const CLIENT_JS = `(() => {
  // Endless Jackson Pollock-esque procedural action-painting background
  const pollockCanvas = document.getElementById('pollockBg');
  if (pollockCanvas && pollockCanvas.getContext) {
    const ctx = pollockCanvas.getContext('2d');
    const CHUNK_H = 1000;
    const BLEED = 220;
    const chunkCache = new Map();
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let viewW = window.innerWidth;
    let viewH = window.innerHeight;

    // Seed per path so every page has its own continuous endless canvas
    let pageSeed = 19480130;
    const pathStr = window.location.pathname || '/';
    for (let i = 0; i < pathStr.length; i++) {
      pageSeed = (Math.imul(pageSeed, 31) + pathStr.charCodeAt(i)) >>> 0;
    }

    function mulberry32(seed) {
      let a = seed >>> 0;
      return function () {
        a |= 0;
        a = (a + 0x6d2b79f5) | 0;
        let t = Math.imul(a ^ (a >>> 15), 1 | a);
        t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
      };
    }

    const UNDER_PALETTE = [
      'rgba(32, 52, 84, 0.36)',
      'rgba(68, 44, 28, 0.34)',
      'rgba(34, 58, 54, 0.32)',
      'rgba(54, 34, 44, 0.30)',
    ];
    const DRIP_PALETTE = [
      { color: '#c9963b', alpha: 0.52, weight: 1.0 },  // raw ochre
      { color: '#e6dcc8', alpha: 0.44, weight: 0.9 },  // warm bone / titanium cream
      { color: '#b84a39', alpha: 0.48, weight: 0.85 }, // Venetian rust
      { color: '#8b9bb0', alpha: 0.40, weight: 0.8 },  // slate silver
      { color: '#05070c', alpha: 0.72, weight: 1.2 },  // enamel black
      { color: '#4ecdc4', alpha: 0.36, weight: 0.65 }, // verdigris / mint accent
      { color: '#e3b341', alpha: 0.42, weight: 0.55 }, // cadmium gold
      { color: '#f4efe6', alpha: 0.34, weight: 0.5 },  // fine ivory
    ];

    function pick(rng, arr) {
      return arr[Math.floor(rng() * arr.length)];
    }

    function drawDripRibbon(c, rng, w, yOffset, style, steps, baseWidth) {
      let x = rng() * (w + 160) - 80;
      let y = yOffset + rng() * CHUNK_H;
      let angle = rng() * Math.PI * 2;
      let angVel = (rng() - 0.5) * 0.45;
      let speed = 10 + rng() * 24;

      c.save();
      c.fillStyle = style.color;
      c.strokeStyle = style.color;
      c.globalAlpha = style.alpha;
      c.lineCap = 'round';
      c.lineJoin = 'round';

      let prevX = x;
      let prevY = y;
      for (let i = 0; i < steps; i++) {
        // Periodic whip-snaps & sweeping gesture curves
        if (rng() < 0.09) {
          angVel = (rng() - 0.5) * 0.9;
          speed = 8 + rng() * 32;
        } else {
          angVel += (rng() - 0.5) * 0.22;
          angVel *= 0.92;
          speed = Math.max(4, Math.min(44, speed + (rng() - 0.5) * 6));
        }
        angle += angVel;
        const nx = x + Math.cos(angle) * speed;
        const ny = y + Math.sin(angle) * speed;

        // Paint thins on fast whips and pools on slow turns
        const width = Math.max(0.55, (baseWidth * 14) / (speed + 6));
        c.lineWidth = width;
        c.beginPath();
        c.moveTo(prevX, prevY);
        const mx = (prevX + nx) * 0.5;
        const my = (prevY + ny) * 0.5;
        c.quadraticCurveTo(x, y, mx, my);
        c.stroke();

        // Organic paint pool bead on slow turns
        if (speed < 11 && rng() < 0.32) {
          const r = width * (0.9 + rng() * 1.4);
          c.beginPath();
          c.ellipse(x, y, r, r * (0.7 + rng() * 0.5), angle, 0, Math.PI * 2);
          c.fill();
        }

        // Satellite micro-splatters flung off fast arcs
        if (speed > 20 && rng() < 0.28) {
          const count = 1 + Math.floor(rng() * 3);
          for (let s = 0; s < count; s++) {
            const perp = angle + (rng() < 0.5 ? 1 : -1) * (Math.PI * 0.4 + rng() * 0.6);
            const dist = 4 + rng() * 28;
            const sr = 0.6 + rng() * 2.2;
            c.beginPath();
            c.arc(x + Math.cos(perp) * dist, y + Math.sin(perp) * dist, sr, 0, Math.PI * 2);
            c.fill();
          }
        }

        prevX = mx;
        prevY = my;
        x = nx;
        y = ny;
      }
      c.restore();
    }

    function drawSplatterBurst(c, rng, w, yOffset, style) {
      const cx = rng() * w;
      const cy = yOffset + rng() * CHUNK_H;
      const dir = rng() * Math.PI * 2;
      const drops = 8 + Math.floor(rng() * 18);
      c.save();
      c.fillStyle = style.color;
      c.globalAlpha = style.alpha * 0.85;
      for (let i = 0; i < drops; i++) {
        const spread = (rng() - 0.5) * 1.1;
        const dist = Math.pow(rng(), 1.4) * 95;
        const dx = cx + Math.cos(dir + spread) * dist;
        const dy = cy + Math.sin(dir + spread) * dist;
        const r = Math.max(0.7, (1 - dist / 110) * (1.2 + rng() * 4.8));
        c.beginPath();
        c.ellipse(dx, dy, r * (1 + rng() * 0.5), r, dir + spread, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    function renderChunk(chunkIndex) {
      const off = document.createElement('canvas');
      off.width = Math.max(1, Math.ceil(viewW * dpr));
      off.height = Math.ceil((CHUNK_H + BLEED * 2) * dpr);
      const c = off.getContext('2d');
      c.scale(dpr, dpr);

      const seed = (pageSeed ^ Math.imul(chunkIndex + 10007, 0x9e3779b1)) >>> 0;
      const rng = mulberry32(seed);
      const density = Math.max(0.65, Math.min(1.5, viewW / 1100));

      // Layer 1: Broad atmospheric under-pours
      const underCount = Math.round(7 * density);
      for (let i = 0; i < underCount; i++) {
        drawDripRibbon(
          c,
          rng,
          viewW,
          BLEED,
          { color: pick(rng, UNDER_PALETTE), alpha: 1 },
          18 + Math.floor(rng() * 16),
          5.5 + rng() * 5.0
        );
      }

      // Layer 2: Primary sweeping enamel drip ribbons
      const dripCount = Math.round(28 * density);
      for (let i = 0; i < dripCount; i++) {
        const style = pick(rng, DRIP_PALETTE);
        drawDripRibbon(
          c,
          rng,
          viewW,
          BLEED,
          style,
          24 + Math.floor(rng() * 34),
          (1.2 + rng() * 2.6) * style.weight
        );
      }

      // Layer 3: Whipped splatter bursts
      const burstCount = Math.round(18 * density);
      for (let i = 0; i < burstCount; i++) {
        drawSplatterBurst(c, rng, viewW, BLEED, pick(rng, DRIP_PALETTE));
      }

      // Layer 4: Fine high-energy ink & ivory filaments
      const fineCount = Math.round(16 * density);
      for (let i = 0; i < fineCount; i++) {
        const style = pick(rng, DRIP_PALETTE);
        drawDripRibbon(
          c,
          rng,
          viewW,
          BLEED,
          { color: style.color, alpha: style.alpha * 0.9 },
          30 + Math.floor(rng() * 28),
          0.55 + rng() * 0.85
        );
      }

      return off;
    }

    function getChunk(idx) {
      let tile = chunkCache.get(idx);
      if (!tile) {
        tile = renderChunk(idx);
        chunkCache.set(idx, tile);
      }
      return tile;
    }

    let rafPending = false;
    function drawViewport() {
      rafPending = false;
      const scrollY = window.scrollY || window.pageYOffset || 0;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#0b0f18';
      ctx.fillRect(0, 0, viewW, viewH);

      const firstChunk = Math.floor((scrollY - BLEED) / CHUNK_H);
      const lastChunk = Math.floor((scrollY + viewH + BLEED) / CHUNK_H);

      for (let idx = firstChunk; idx <= lastChunk; idx++) {
        const tile = getChunk(idx);
        const destY = idx * CHUNK_H - BLEED - scrollY;
        ctx.drawImage(tile, 0, destY, viewW, CHUNK_H + BLEED * 2);
      }

      // Evict far-away chunks so memory stays tiny during infinite scroll
      if (chunkCache.size > 10) {
        for (const key of chunkCache.keys()) {
          if (key < firstChunk - 2 || key > lastChunk + 2) {
            chunkCache.delete(key);
          }
        }
      }
    }

    function scheduleDraw() {
      if (!rafPending) {
        rafPending = true;
        requestAnimationFrame(drawViewport);
      }
    }

    function resizeCanvas() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      const newW = window.innerWidth;
      const newH = window.innerHeight;
      const widthChanged = Math.abs(newW - viewW) > 2;
      viewW = newW;
      viewH = newH;
      pollockCanvas.width = Math.max(1, Math.ceil(viewW * dpr));
      pollockCanvas.height = Math.max(1, Math.ceil(viewH * dpr));
      if (widthChanged) chunkCache.clear();
      drawViewport();
    }

    resizeCanvas();
    window.addEventListener('scroll', scheduleDraw, { passive: true });
    window.addEventListener('resize', () => {
      clearTimeout(resizeCanvas._t);
      resizeCanvas._t = setTimeout(resizeCanvas, 120);
    });
  }

  // Parallax endless scroll for the seamless looping retro-futurist space mural
  const spaceBgEl = document.querySelector('.space-bg');
  if (spaceBgEl) {
    let spaceTicking = false;
    function updateSpaceBg() {
      spaceTicking = false;
      const y = -(window.scrollY || window.pageYOffset || 0) * 0.35;
      spaceBgEl.style.backgroundPosition = 'center ' + y.toFixed(1) + 'px';
    }
    window.addEventListener(
      'scroll',
      () => {
        if (!spaceTicking) {
          spaceTicking = true;
          requestAnimationFrame(updateSpaceBg);
        }
      },
      { passive: true }
    );
    updateSpaceBg();
  }

  // Lightbox with keyboard arrow, button, and mobile swipe navigation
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

  // Global search across all posts via /search-index.json
  const input = document.getElementById('feedSearch');
  const clearBtn = document.getElementById('feedSearchClear');
  const resultsEl = document.getElementById('searchResults');
  const feedListEl = document.getElementById('feedList');
  const paginationEl = document.getElementById('feedPagination');
  const scrollStatusEl = document.getElementById('feedScrollStatus');
  const sentinelEl = document.getElementById('feedSentinel');
  const archiveWrapEl = document.getElementById('archiveWrap');
  let infiniteScrollActive = false;

  // Endless scroll on feed pages (progressively enhances static /page/N/ pagination)
  if (feedListEl && sentinelEl && 'IntersectionObserver' in window) {
    const startPage = parseInt(feedListEl.dataset.page || '1', 10);
    const totalPages = parseInt(feedListEl.dataset.totalPages || '1', 10);
    let nextPage = startPage + 1;
    let loading = false;

    if (totalPages > startPage) {
      infiniteScrollActive = true;
      if (paginationEl) paginationEl.hidden = true;

      async function loadNextPage() {
        if (loading || nextPage > totalPages || feedListEl.hidden) return;
        loading = true;
        if (scrollStatusEl) {
          scrollStatusEl.hidden = false;
          scrollStatusEl.textContent = 'Loading older posts\u2026';
        }
        try {
          const res = await fetch('/page/' + nextPage + '/');
          if (!res.ok) throw new Error('HTTP ' + res.status);
          const html = await res.text();
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const newCards = doc.querySelectorAll('#feedList > .feed-card');
          const frag = document.createDocumentFragment();
          newCards.forEach((card) => frag.appendChild(document.importNode(card, true)));
          feedListEl.appendChild(frag);
          nextPage += 1;

          if (nextPage > totalPages) {
            observer.disconnect();
            if (scrollStatusEl) {
              scrollStatusEl.hidden = false;
              scrollStatusEl.textContent = 'End of feed';
            }
          } else if (scrollStatusEl) {
            scrollStatusEl.hidden = true;
          }
        } catch (err) {
          if (scrollStatusEl) {
            scrollStatusEl.hidden = false;
            scrollStatusEl.innerHTML =
              '<button type="button" class="btn" id="feedLoadMoreBtn">Load older posts</button>';
            const retryBtn = document.getElementById('feedLoadMoreBtn');
            if (retryBtn) retryBtn.addEventListener('click', loadNextPage, { once: true });
          }
        } finally {
          loading = false;
          // If sentinel is still within view after appending, keep filling
          if (nextPage <= totalPages && !feedListEl.hidden) {
            const rect = sentinelEl.getBoundingClientRect();
            if (rect.top <= window.innerHeight + 800) {
              loadNextPage();
            }
          }
        }
      }

      const observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((e) => e.isIntersecting)) {
            loadNextPage();
          }
        },
        { rootMargin: '800px 0px' }
      );
      observer.observe(sentinelEl);
    }
  }

  if (input && resultsEl) {
    let indexPromise = null;
    function loadIndex() {
      if (!indexPromise) {
        indexPromise = fetch('/search-index.json')
          .then((r) => r.json())
          .then((arr) =>
            arr.map((p) => ({
              ...p,
              haystack: (p.t + ' ' + p.d + ' ' + (p.s || '')).toLowerCase(),
            }))
          )
          .catch(() => []);
      }
      return indexPromise;
    }

    function esc(s) {
      return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    }

    let timer = null;
    async function runSearch() {
      const raw = input.value;
      const q = raw.trim().toLowerCase();
      if (clearBtn) clearBtn.classList.toggle('visible', raw.length > 0);

      if (!q) {
        resultsEl.hidden = true;
        resultsEl.innerHTML = '';
        if (feedListEl) feedListEl.hidden = false;
        if (paginationEl) paginationEl.hidden = infiniteScrollActive;
        if (scrollStatusEl && scrollStatusEl.textContent) scrollStatusEl.hidden = false;
        if (archiveWrapEl) archiveWrapEl.hidden = false;
        return;
      }

      const idx = await loadIndex();
      const terms = q.split(/\\s+/).filter(Boolean);
      const matches = [];
      for (const item of idx) {
        let ok = true;
        for (const term of terms) {
          if (!item.haystack.includes(term)) {
            ok = false;
            break;
          }
        }
        if (ok) {
          matches.push(item);
          if (matches.length >= 100) break;
        }
      }

      if (feedListEl) feedListEl.hidden = true;
      if (paginationEl) paginationEl.hidden = true;
      if (scrollStatusEl) scrollStatusEl.hidden = true;
      if (archiveWrapEl) archiveWrapEl.hidden = true;
      resultsEl.hidden = false;

      if (matches.length === 0) {
        resultsEl.innerHTML = '<div class="feed-card empty-state">No posts match "' + esc(raw) + '".</div>';
      } else {
        resultsEl.innerHTML = matches
          .map(
            (m) =>
              '<a class="search-result-item" href="' +
              esc(m.u) +
              '"><div class="search-result-top"><span class="search-result-title">' +
              esc(m.t) +
              '</span><span class="archive-date">' +
              esc(m.d) +
              '</span></div>' +
              (m.s ? '<div class="search-result-excerpt">' + esc(m.s) + '</div>' : '') +
              '</a>'
          )
          .join('');
      }
    }

    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(runSearch, 120);
    });
    if (clearBtn) {
      clearBtn.addEventListener('click', () => {
        input.value = '';
        runSearch();
        input.focus();
      });
    }
  }

  // WOW Comments (WOWA auth + git-native comment relay)
  const commentsEl = document.getElementById('comments');
  if (commentsEl) {
    const slug = commentsEl.dataset.postSlug;
    const wowaIssuer = commentsEl.dataset.wowaIssuer;
    const commentsApi = commentsEl.dataset.commentsApi;
    const listEl = document.getElementById('commentsList');
    const emptyEl = document.getElementById('commentsEmpty');
    const countEl = document.getElementById('commentsCount');
    const signinWrap = document.getElementById('commentSigninWrap');
    const signinBtn = document.getElementById('commentSigninBtn');
    const formWrap = document.getElementById('commentFormWrap');
    const form = document.getElementById('commentForm');
    const textarea = document.getElementById('commentTextarea');
    const submitBtn = document.getElementById('commentSubmitBtn');
    const signoutBtn = document.getElementById('commentSignoutBtn');
    const userAvatar = document.getElementById('commentUserAvatar');
    const userName = document.getElementById('commentUserName');
    const claimLink = document.getElementById('claimIdentityLink');
    const statusEl = document.getElementById('commentStatus');

    const TOKEN_KEY = 'wowa_token_v1';

    function decodeJwtPayload(token) {
      try {
        const part = token.split('.')[1];
        const b64 = part.replace(/-/g, '+').replace(/_/g, '/');
        const padded = b64 + '==='.slice((b64.length + 3) % 4);
        const bytes = Uint8Array.from(atob(padded), (c) => c.charCodeAt(0));
        return JSON.parse(new TextDecoder().decode(bytes));
      } catch {
        return null;
      }
    }

    function getStoredAuth() {
      const token = localStorage.getItem(TOKEN_KEY);
      if (!token) return null;
      const payload = decodeJwtPayload(token);
      if (!payload || (payload.exp && payload.exp * 1000 < Date.now() + 15000)) {
        localStorage.removeItem(TOKEN_KEY);
        return null;
      }
      return { token, payload };
    }

    // Capture #wowa_token=... on OAuth callback return
    let justSignedIn = false;
    if (window.location.hash && window.location.hash.includes('wowa_token=')) {
      const params = new URLSearchParams(window.location.hash.slice(1));
      const incoming = params.get('wowa_token');
      if (incoming && decodeJwtPayload(incoming)) {
        localStorage.setItem(TOKEN_KEY, incoming);
        justSignedIn = true;
      }
      history.replaceState(null, '', window.location.pathname + window.location.search + '#comments');
    }

    function renderAuthState() {
      const auth = getStoredAuth();
      if (signinBtn) {
        const redirectUri = window.location.origin + window.location.pathname;
        signinBtn.href = wowaIssuer + '/login?redirect_uri=' + encodeURIComponent(redirectUri);
      }
      if (auth) {
        if (signinWrap) signinWrap.hidden = true;
        if (formWrap) formWrap.hidden = false;
        if (userName) userName.textContent = (auth.payload.name || auth.payload.handle || 'Signed in') + ' (' + (auth.payload.handle || '') + ')';
        if (userAvatar) {
          if (auth.payload.avatar) {
            userAvatar.src = auth.payload.avatar;
            userAvatar.hidden = false;
          } else {
            userAvatar.hidden = true;
          }
        }
        if (claimLink) {
          const qp = new URLSearchParams();
          if (auth.payload.name) qp.set('name', auth.payload.name);
          if (auth.payload.handle) {
            const h = auth.payload.handle;
            qp.set('handle', h);
            qp.set('proof', h.includes(':') || !auth.payload.provider ? h : auth.payload.provider + ':' + h);
          } else if (auth.payload.sub) {
            qp.set('proof', auth.payload.sub);
          }
          if (auth.payload.avatar) qp.set('avatar', auth.payload.avatar);
          claimLink.href = '${WOWI_APP_URL}?' + qp.toString();
          claimLink.hidden = false;
        }
      } else {
        if (signinWrap) signinWrap.hidden = false;
        if (formWrap) formWrap.hidden = true;
        if (claimLink) claimLink.hidden = true;
      }
    }

    function escHtml(s) {
      return String(s || '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
    }

    function formatReplyDate(iso) {
      const d = new Date(iso);
      if (Number.isNaN(d.getTime())) return iso || '';
      return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' });
    }

    function renderPlainMarkdown(body) {
      return String(body || '')
        .trim()
        .split(/\\n{2,}/)
        .map((p) => '<p>' + escHtml(p).replace(/\\n/g, '<br>') + '</p>')
        .join('');
    }

    function appendReplyNode(reply) {
      if (!listEl || !reply || !reply.id) return;
      if (listEl.querySelector('[data-reply-id="' + CSS.escape(reply.id) + '"]')) return;
      if (emptyEl) emptyEl.hidden = true;
      const art = document.createElement('article');
      art.className = 'comment-item';
      art.dataset.replyId = reply.id;
      const avatarHtml = reply.authorAvatar
        ? '<img class="comment-avatar" src="' + escHtml(reply.authorAvatar) + '" alt="" loading="lazy">'
        : '';
      const authorLabel = reply.authorUrl
        ? '<a class="comment-author" href="' + escHtml(reply.authorUrl) + '" target="_blank" rel="noreferrer">' + escHtml(reply.authorName || reply.author) + '</a>'
        : '<span class="comment-author">' + escHtml(reply.authorName || reply.author) + '</span>';
      const dateLink = reply.githubUrl
        ? '<a class="comment-date" href="' + escHtml(reply.githubUrl) + '" target="_blank" rel="noreferrer" title="View raw Markdown on GitHub">' + escHtml(formatReplyDate(reply.date)) + '</a>'
        : '<time class="comment-date" datetime="' + escHtml(reply.date) + '">' + escHtml(formatReplyDate(reply.date)) + '</time>';
      art.innerHTML =
        '<div class="comment-meta">' +
        avatarHtml +
        authorLabel +
        '<span class="comment-handle">' + escHtml(reply.author) + '</span>' +
        dateLink +
        '</div>' +
        '<div class="comment-body">' + renderPlainMarkdown(reply.body) + '</div>';
      listEl.appendChild(art);
      if (countEl) {
        const total = listEl.querySelectorAll('.comment-item').length;
        countEl.textContent = String(total);
      }
    }

    renderAuthState();
    if (justSignedIn) {
      commentsEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (textarea) setTimeout(() => textarea.focus(), 250);
    }

    // Hydrate any newly committed replies from the relay (instant, before GH Pages rebuilds)
    fetch(commentsApi + '/replies?post=' + encodeURIComponent(slug))
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data && Array.isArray(data.replies)) {
          data.replies.forEach(appendReplyNode);
        }
      })
      .catch(() => {});

    if (signoutBtn) {
      signoutBtn.addEventListener('click', () => {
        localStorage.removeItem(TOKEN_KEY);
        if (statusEl) {
          statusEl.textContent = '';
          statusEl.className = 'comment-status';
        }
        renderAuthState();
    if (justSignedIn) {
      commentsEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (textarea) setTimeout(() => textarea.focus(), 250);
    }
      });
    }

    if (form) {
      form.addEventListener('submit', async (e) => {
        e.preventDefault();
        const auth = getStoredAuth();
        if (!auth) {
          renderAuthState();
    if (justSignedIn) {
      commentsEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (textarea) setTimeout(() => textarea.focus(), 250);
    }
          return;
        }
        const body = (textarea.value || '').trim();
        if (!body) return;

        submitBtn.disabled = true;
        statusEl.className = 'comment-status';
        statusEl.textContent = 'Publishing to git…';

        try {
          const res = await fetch(commentsApi + '/replies', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: 'Bearer ' + auth.token,
            },
            body: JSON.stringify({ post: slug, body }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) {
            if (res.status === 401) {
              localStorage.removeItem(TOKEN_KEY);
              renderAuthState();
    if (justSignedIn) {
      commentsEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      if (textarea) setTimeout(() => textarea.focus(), 250);
    }
            }
            throw new Error(data.error || 'Failed to publish reply (' + res.status + ')');
          }
          appendReplyNode(data.reply);
          textarea.value = '';
          statusEl.className = 'comment-status ok';
          statusEl.textContent = 'Reply saved to GitHub!';
        } catch (err) {
          statusEl.className = 'comment-status error';
          statusEl.textContent = err.message || 'Could not post reply.';
        } finally {
          submitBtn.disabled = false;
        }
      });
    }
  }

  // QR Code contact card modal
  const qrBtn = document.getElementById('openQrBtn');
  const qrModal = document.getElementById('qrModal');
  const qrClose = document.getElementById('closeQrBtn');
  if (qrBtn && qrModal) {
    const closeQr = () => { qrModal.hidden = true; };
    qrBtn.addEventListener('click', () => { qrModal.hidden = false; });
    if (qrClose) qrClose.addEventListener('click', closeQr);
    qrModal.addEventListener('click', (e) => {
      if (e.target === qrModal) closeQr();
    });
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !qrModal.hidden) closeQr();
    });
  }
})();
`;

const CALENDAR_SVG = `<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>`;
const CSS_HASH = crypto.createHash('sha256').update(CSS).digest('hex').slice(0, 8);
const JS_HASH = crypto.createHash('sha256').update(CLIENT_JS).digest('hex').slice(0, 8);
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
  imageWidth = 1200,
  imageHeight = 630,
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
  const imgDims =
    imageWidth && imageHeight
      ? `\n  <meta property="og:image:width" content="${imageWidth}" />\n  <meta property="og:image:height" content="${imageHeight}" />`
      : '';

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
  <link rel="alternate" type="text/vcard" title="${escapeHtml(identity.name)} vCard" href="/identity.vcf" />
${identity.links.map((l) => `  <link rel="me" href="${escapeHtml(l.href)}" />`).join('\n')}
  <meta property="og:type" content="${escapeHtml(ogType)}" />
  <meta property="og:site_name" content="${escapeHtml(SITE_TITLE)}" />
  <meta property="og:title" content="${safeOgTitle}" />
  <meta property="og:description" content="${safeDesc}" />
  <meta property="og:url" content="${safeUrl}" />
  <meta property="og:image" content="${safeImg}" />
  <meta property="og:image:secure_url" content="${safeImg}" />
  <meta property="og:image:type" content="image/jpeg" />${imgDims}
  <meta property="og:image:alt" content="${safeOgTitle}" />${
    publishedTime ? `\n  <meta property="article:published_time" content="${escapeHtml(publishedTime)}" />` : ''
  }
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${safeOgTitle}" />
  <meta name="twitter:description" content="${safeDesc}" />
  <meta name="twitter:image" content="${safeImg}" />
  <link rel="stylesheet" href="/styles.css?v=${CSS_HASH}" />
</head>
<body>
  <div class="space-bg" aria-hidden="true"></div>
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
    <a href="/rss.xml">RSS</a> ·
    <a href="/identity.vcf">vCard</a>
  </footer>

  <div id="lightbox" class="feed-lightbox" role="dialog" aria-modal="true" aria-label="Image preview">
    <button id="lightboxClose" type="button" class="feed-lightbox-close" aria-label="Close image">&times;</button>
    <button id="lightboxPrev" type="button" class="feed-lightbox-nav feed-lightbox-prev" aria-label="Previous image" hidden>&lsaquo;</button>
    <img id="lightboxImg" src="" alt="" class="feed-lightbox-img" />
    <button id="lightboxNext" type="button" class="feed-lightbox-nav feed-lightbox-next" aria-label="Next image" hidden>&rsaquo;</button>
    <div id="lightboxCounter" class="feed-lightbox-counter" hidden></div>
  </div>

  <script src="/app.js?v=${JS_HASH}" defer></script>
</body>
</html>
`;
}

function renderFeedPage(pagePosts, totalPosts, pageNum, totalPages, identity) {
  const socialPills = identity.links
    .map(
      (l) =>
        `<a href="${escapeHtml(l.href)}" target="_blank" rel="me noreferrer" class="social-pill">${escapeHtml(l.label)}</a>`
    )
    .join('\n');

  const cards = pagePosts
    .map(
      (post) => `
    <article class="feed-card">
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
      ${post.originHtml ? `<p class="post-origin">${post.originHtml}</p>` : ''}
    </article>`
    )
    .join('\n');

  const prevUrl = pageNum > 1 ? (pageNum === 2 ? '/' : `/page/${pageNum - 1}/`) : null;
  const nextUrl = pageNum < totalPages ? `/page/${pageNum + 1}/` : null;

  const pagination =
    totalPages > 1
      ? `<nav id="feedPagination" class="pagination" aria-label="Feed pages">
      ${prevUrl ? `<a href="${prevUrl}" class="btn">&larr; Newer</a>` : '<div></div>'}
      <span class="pagination-info">Page ${pageNum} of ${totalPages}</span>
      ${nextUrl ? `<a href="${nextUrl}" class="btn">Older &rarr;</a>` : '<div></div>'}
    </nav>`
      : '';

  const banner =
    pageNum === 1
      ? `<section class="banner">
    <div class="banner-inner">
      <div class="identity-row">
        <img src="${escapeHtml(identity.avatarUrl)}" alt="Ben Lackey" class="identity-avatar" />
        <div>
          <h1 class="identity-title">Ben Lackey</h1>
          <p class="identity-meta">${totalPosts.toLocaleString()} posts · Open GitHub feed in <a href="https://wideopenweb.com/" target="_blank" rel="noreferrer">Wide Open Web</a> format</p>
          <div class="identity-bio">${identity.bioHtml}</div>
          <div class="social-pills">
            <a href="/identity.vcf" download="benlackey.vcf" class="social-pill social-pill-accent">Save Contact (vCard)</a>
            <button type="button" id="openQrBtn" class="social-pill social-pill-accent">QR Code</button>
            <span style="flex-basis:100%;height:0" aria-hidden="true"></span>
            ${socialPills}
          </div>
        </div>
      </div>
    </div>
  </section>
  <div id="qrModal" class="qr-modal" role="dialog" aria-modal="true" aria-label="Contact QR code" hidden>
    <div class="qr-modal-card">
      <button type="button" id="closeQrBtn" class="qr-modal-close" aria-label="Close">&times;</button>
      <h2>Save ${escapeHtml(identity.name)}</h2>
      <p>Scan with your phone camera to add my vCard contact directly.</p>
      <div class="qr-modal-svg">
        <img src="/identity/qr.svg" alt="QR code for benlackey.com vCard" />
      </div>
      <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap">
        <a href="/identity.vcf" download="benlackey.vcf" class="btn">Download vCard</a>
        <a href="/card/" class="btn">Full-Screen Card</a>
      </div>
    </div>
  </div>`
      : `<section class="banner">
    <div class="banner-inner">
      <div class="post-banner-inner">
        <div>
          <div class="post-badge">FEED · PAGE ${pageNum} OF ${totalPages}</div>
          <h1 class="post-banner-title">Ben Lackey</h1>
        </div>
        <div class="post-banner-actions">
          <a href="/" class="btn">&larr; Latest Posts</a>
          <a href="/posts/" class="btn">Archive</a>
        </div>
      </div>
    </div>
  </section>`;

  const body = `
  ${banner}

  <div class="container">
    <div class="feed-toolbar">
      <div class="feed-search-wrap">
        ${SEARCH_SVG}
        <input id="feedSearch" type="text" class="feed-search-input" placeholder="Search all ${totalPosts.toLocaleString()} posts…" aria-label="Search posts" />
        <button id="feedSearchClear" type="button" class="feed-search-clear" aria-label="Clear filter">&times;</button>
      </div>
    </div>

    <div id="searchResults" class="search-results" hidden></div>

    <div id="feedList" class="feed-list" data-page="${pageNum}" data-total-pages="${totalPages}">
      ${cards}
    </div>

    <div id="feedScrollStatus" class="feed-scroll-status" hidden></div>
    <div id="feedSentinel" class="feed-sentinel" aria-hidden="true"></div>

    ${pagination}
  </div>`;

  const pageUrl = pageNum === 1 ? `${SITE_URL}/` : `${SITE_URL}/page/${pageNum}/`;
  return renderLayout({
    title: pageNum === 1 ? SITE_TITLE : `Page ${pageNum} — ${SITE_TITLE}`,
    description: SITE_DESCRIPTION,
    url: pageUrl,
    image: `${SITE_URL}/og/home.jpg?v=3`,
    activeNav: 'feed',
    identity,
    body,
  });
}

function renderArchivePage(posts, identity) {
  const byYear = new Map();
  for (const post of posts) {
    if (!byYear.has(post.year)) byYear.set(post.year, []);
    byYear.get(post.year).push(post);
  }
  const years = Array.from(byYear.keys()).sort((a, b) => b - a);
  const yearNav = years
    .map((y) => `<a href="#y-${y}" class="year-pill">${y} (${byYear.get(y).length})</a>`)
    .join('\n');

  const sections = years
    .map((y) => {
      const items = byYear
        .get(y)
        .map(
          (post) => `
      <li class="archive-item">
        <a href="${escapeHtml(post.url)}" class="archive-title">${escapeHtml(post.title)}</a>
        <time class="archive-date" datetime="${escapeHtml(post.date)}">${escapeHtml(post.dateShort)}</time>
      </li>`
        )
        .join('\n');
      return `<h2 id="y-${y}" class="archive-year-heading">${y}</h2>\n<ul class="archive-list">${items}</ul>`;
    })
    .join('\n');

  const body = `
  <section class="banner">
    <div class="banner-inner">
      <div class="post-banner-inner">
        <div>
          <div class="post-badge">ARCHIVE</div>
          <h1 class="post-banner-title">All Posts</h1>
          <p class="identity-meta" style="margin:0">${posts.length.toLocaleString()} posts ordered newest first</p>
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
        <input id="feedSearch" type="text" class="feed-search-input" placeholder="Search all ${posts.length.toLocaleString()} posts…" aria-label="Search posts" />
        <button id="feedSearchClear" type="button" class="feed-search-clear" aria-label="Clear filter">&times;</button>
      </div>
    </div>

    <div id="searchResults" class="search-results" hidden></div>

    <div id="archiveWrap">
      <div class="year-nav">${yearNav}</div>
      ${sections}
    </div>
  </div>`;

  return renderLayout({
    title: `Archive — ${SITE_TITLE}`,
    description: `All ${posts.length.toLocaleString()} posts on benlackey.com.`,
    url: `${SITE_URL}/posts/`,
    image: `${SITE_URL}/og/home.jpg?v=3`,
    activeNav: 'archive',
    identity,
    body,
  });
}

function loadRepliesForSlug(slug) {
  const dir = path.join(REPLIES_DIR, slug);
  if (!fs.existsSync(dir)) return [];
  const files = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .sort();
  const replies = [];
  for (const file of files) {
    const raw = fs.readFileSync(path.join(dir, file), 'utf8');
    const spaceBgSrc = path.join(IDENTITY_DIR, 'space-bg.jpg');
  if (fs.existsSync(spaceBgSrc)) {
    fs.copyFileSync(spaceBgSrc, path.join(MEDIA_DIR, 'space-bg.jpg'));
  }

  const lines = raw.split(/\r?\n/);
    const meta = {};
    let i = 0;
    while (i < lines.length) {
      const trimmed = lines[i].trim();
      if (!trimmed) {
        i++;
        continue;
      }
      const m = trimmed.match(/^<!--\s*([a-zA-Z0-9_-]+)\s*:\s*(.+?)\s*-->$/);
      if (m) {
        meta[m[1].toLowerCase()] = m[2].trim();
        i++;
        continue;
      }
      break;
    }
    const bodyMd = lines.slice(i).join('\n').trim();
    const id = meta.id || file.replace(/\.md$/i, '');
    const relPath = `replies/${slug}/${file}`;
    replies.push({
      id,
      author: meta.author || 'anonymous',
      authorName: meta['author-name'] || meta.author || 'Anonymous',
      authorAvatar: meta['author-avatar'] || '',
      authorUrl: meta['author-url'] || '',
      date: meta.date || '',
      dateShort: meta.date ? formatDateShort(meta.date) : '',
      bodyHtml: marked.parse(bodyMd),
      githubUrl: `${REPO_URL}/blob/${REPO_BRANCH}/${encodeGithubPath(relPath)}`,
    });
  }
  replies.sort((a, b) => (a.date || a.id).localeCompare(b.date || b.id));
  return replies;
}

function renderCommentsSection(post) {
  const replies = loadRepliesForSlug(post.slug);
  const itemsHtml = replies
    .map(
      (r) => `
        <article class="comment-item" data-reply-id="${escapeHtml(r.id)}">
          <div class="comment-meta">
            ${r.authorAvatar ? `<img class="comment-avatar" src="${escapeHtml(r.authorAvatar)}" alt="" loading="lazy">` : ''}
            ${
              r.authorUrl
                ? `<a class="comment-author" href="${escapeHtml(r.authorUrl)}" target="_blank" rel="noreferrer">${escapeHtml(r.authorName)}</a>`
                : `<span class="comment-author">${escapeHtml(r.authorName)}</span>`
            }
            <span class="comment-handle">${escapeHtml(r.author)}</span>
            <a class="comment-date" href="${escapeHtml(r.githubUrl)}" target="_blank" rel="noreferrer" title="View raw Markdown on GitHub">${escapeHtml(r.dateShort || r.date)}</a>
          </div>
          <div class="comment-body">${r.bodyHtml}</div>
        </article>`
    )
    .join('\n');

  const signinUrl = `${WOWA_ISSUER}/login?redirect_uri=${encodeURIComponent(`${SITE_URL}${post.url}`)}`;

  return `
    <section class="feed-card comments-section" id="comments" data-post-slug="${escapeHtml(post.slug)}" data-wowa-issuer="${escapeHtml(WOWA_ISSUER)}" data-comments-api="${escapeHtml(COMMENTS_API)}">
      <div class="comments-header">
        <h2 class="comments-title">Replies (<span id="commentsCount">${replies.length}</span>)</h2>
      </div>
      <div class="comments-list" id="commentsList">
        ${itemsHtml}
      </div>
      <p class="comments-empty" id="commentsEmpty"${replies.length > 0 ? ' hidden' : ''}>No replies yet. Be the first to reply.</p>
      <div class="comment-composer">
        <div class="comment-signin-row" id="commentSigninWrap">
          <a class="btn comment-btn-primary" id="commentSigninBtn" href="${escapeHtml(signinUrl)}">Sign in with WOW Auth</a>
        </div>
        <div id="commentFormWrap" hidden>
          <div class="comment-user-bar">
            <div class="comment-user-info">
              <img class="comment-avatar" id="commentUserAvatar" src="" alt="" hidden>
              <span id="commentUserName"></span>
            </div>
            <div class="comment-user-actions">
              <a class="comment-signout" id="claimIdentityLink" href="${WOWI_APP_URL}" target="_blank" rel="noreferrer" hidden>Get your own WOW identity</a>
              <button type="button" class="comment-signout" id="commentSignoutBtn">Sign out</button>
            </div>
          </div>
          <form id="commentForm">
            <textarea class="comment-textarea" id="commentTextarea" placeholder="Write a reply (Markdown supported)…" required maxlength="10000"></textarea>
            <div class="comment-actions">
              <span></span>
              <button type="submit" class="btn comment-btn-primary" id="commentSubmitBtn">Post reply</button>
            </div>
          </form>
        </div>
        <div class="comment-status" id="commentStatus"></div>
      </div>
    </section>`;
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
      ${post.originHtml ? `<p class="post-origin">${post.originHtml}</p>` : ''}
    </article>

    ${renderCommentsSection(post)}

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
    image: post.ogImageUrl,
    imageWidth: post.ogImageWidth,
    imageHeight: post.ogImageHeight,
    ogType: 'article',
    publishedTime: post.date,
    activeNav: '',
    identity,
    body,
  });
}

function render404Page(posts, identity) {
  const legacyMap = {};
  for (const post of posts.slice(0, 120)) {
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
    image: `${SITE_URL}/og/home.jpg?v=3`,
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

function renderShareCardPage(identity) {
  const pills = identity.links
    .map(
      (l) =>
        `<a href="${escapeHtml(l.href)}" target="_blank" rel="me noreferrer" class="card-pill">${escapeHtml(l.label)}</a>`
    )
    .join('\n        ');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
  <title>${escapeHtml(identity.name)} — Contact Card</title>
  <meta name="description" content="Scan or tap to save ${escapeHtml(identity.name)}'s Wide Open Web contact card." />
  <meta name="theme-color" content="#0b0e14" />
  <meta name="apple-mobile-web-app-capable" content="yes" />
  <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
  <meta name="apple-mobile-web-app-title" content="${escapeHtml(identity.name)}" />
  <meta property="og:type" content="profile" />
  <meta property="og:site_name" content="${escapeHtml(SITE_TITLE)}" />
  <meta property="og:title" content="${escapeHtml(identity.name)} — Contact Card" />
  <meta property="og:description" content="Save ${escapeHtml(identity.name)}'s vCard contact and social links." />
  <meta property="og:url" content="${SITE_URL}/card/" />
  <meta property="og:image" content="${SITE_URL}/og/home.jpg?v=3" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${escapeHtml(identity.name)} — Contact Card" />
  <meta name="twitter:description" content="Save ${escapeHtml(identity.name)}'s vCard contact and social links." />
  <meta name="twitter:image" content="${SITE_URL}/og/home.jpg?v=3" />
  <link rel="manifest" href="/card/manifest.webmanifest" />
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
  <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192.png" />
  <link rel="alternate" type="text/vcard" title="${escapeHtml(identity.name)} vCard" href="/identity.vcf" />
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100dvh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 20px;
      background: #151312 url('/media/space-bg.jpg?v=10') center top / cover no-repeat;
      color: #eef2f7;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
    .share-card {
      width: 100%;
      max-width: 380px;
      background: rgba(18, 23, 34, 0.88);
      backdrop-filter: blur(10px);
      border: 1px solid rgba(255, 255, 255, 0.14);
      border-radius: 22px;
      padding: 28px 24px 24px;
      text-align: center;
      box-shadow: 0 24px 60px rgba(0, 0, 0, 0.45);
    }
    .avatar {
      width: 80px;
      height: 80px;
      border-radius: 999px;
      object-fit: cover;
      border: 2px solid rgba(255, 255, 255, 0.22);
      margin-bottom: 12px;
    }
    h1 { margin: 0 0 4px; font-size: 1.45rem; letter-spacing: -0.02em; }
    .domain { color: #60a5fa; text-decoration: none; font-size: 0.9rem; }
    .qr-wrap {
      width: 224px;
      height: 224px;
      margin: 18px auto;
      background: #fff;
      border-radius: 16px;
      padding: 10px;
    }
    .qr-wrap img { width: 100%; height: 100%; display: block; }
    .actions { display: flex; gap: 10px; justify-content: center; margin-bottom: 16px; }
    .btn {
      flex: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 11px 14px;
      border-radius: 12px;
      font: inherit;
      font-size: 0.9rem;
      font-weight: 600;
      text-decoration: none;
      cursor: pointer;
      border: 1px solid rgba(255, 255, 255, 0.16);
      background: #182030;
      color: #eef2f7;
    }
    .btn-primary {
      background: #3b82f6;
      border-color: #3b82f6;
      color: #fff;
    }
    .pills { display: flex; flex-wrap: wrap; gap: 6px; justify-content: center; }
    .card-pill {
      font-size: 0.78rem;
      color: #b9c4d4;
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid rgba(255, 255, 255, 0.09);
      padding: 4px 10px;
      border-radius: 999px;
      text-decoration: none;
    }
    .hint { margin: 16px 0 0; font-size: 0.76rem; color: #7f8da3; }
    .hint a { color: #7f8da3; }
  </style>
</head>
<body>
  <main class="share-card">
    <img src="${escapeHtml(identity.avatarUrl)}" alt="${escapeHtml(identity.name)}" class="avatar" />
    <h1>${escapeHtml(identity.name)}</h1>
    <a href="/" class="domain">${escapeHtml(SITE_URL.replace(/^https?:\/\//, ''))}</a>
    <div class="qr-wrap">
      <img src="/identity/qr.svg" alt="QR code for ${escapeHtml(identity.name)} vCard" />
    </div>
    <div class="actions">
      <a href="/identity.vcf" download="benlackey.vcf" class="btn btn-primary">Save Contact</a>
      <button type="button" id="shareBtn" class="btn">Share</button>
    </div>
    <div class="pills">
      ${pills}
    </div>
    <p class="hint">Tip: Use <strong>Add to Home Screen</strong> to keep this card handy offline · <a href="/">Back to feed</a></p>
  </main>
  <script>
    const btn = document.getElementById('shareBtn');
    if (btn) {
      btn.addEventListener('click', async () => {
        const shareData = { title: ${JSON.stringify(identity.name)}, text: 'Save my Wide Open Web contact card', url: ${JSON.stringify(`${SITE_URL}/card/`)} };
        if (navigator.share) {
          try { await navigator.share(shareData); } catch {}
        } else if (navigator.clipboard) {
          await navigator.clipboard.writeText(shareData.url);
          btn.textContent = 'Link Copied';
          setTimeout(() => { btn.textContent = 'Share'; }, 1500);
        }
      });
    }
  </script>
</body>
</html>`;
}

function renderShareCardManifest(identity) {
  return JSON.stringify(
    {
      name: `${identity.name} — Contact Card`,
      short_name: identity.name,
      start_url: '/card/',
      display: 'standalone',
      background_color: '#0b0e14',
      theme_color: '#0b0e14',
      icons: [
        { src: '/favicon-192.png', sizes: '192x192', type: 'image/png' },
        { src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
      ],
    },
    null,
    2
  );
}

async function main() {
  const t0 = Date.now();
  fs.rmSync(DIST_DIR, { recursive: true, force: true });
  fs.mkdirSync(DIST_DIR, { recursive: true });
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  fs.mkdirSync(OG_DIR, { recursive: true });

  const cnamePath = path.join(ROOT, 'CNAME');
  if (fs.existsSync(cnamePath)) {
    fs.copyFileSync(cnamePath, path.join(DIST_DIR, 'CNAME'));
  }

  const identity = await loadIdentity();
  const posts = await loadPosts();

  // Generate circular headshot favicons & home OG card
  const avatarSrc = path.join(IDENTITY_DIR, 'benlackey.jpg');
  const avatarBuf = fs.existsSync(avatarSrc) ? await makeCircularAvatar(avatarSrc, 84) : null;
  if (fs.existsSync(avatarSrc)) {
    fs.writeFileSync(path.join(DIST_DIR, 'favicon-32.png'), await makeCircularAvatar(avatarSrc, 32));
    fs.writeFileSync(path.join(DIST_DIR, 'favicon-192.png'), await makeCircularAvatar(avatarSrc, 192));
    fs.writeFileSync(path.join(DIST_DIR, 'apple-touch-icon.png'), await makeCircularAvatar(avatarSrc, 180));
  }

  const ogBgPath = path.join(IDENTITY_DIR, 'og-bg.jpg');
  if (fs.existsSync(ogBgPath)) {
    await generateHomeOgCard({
      outFile: path.join(OG_DIR, 'home.jpg'),
      bgPath: ogBgPath,
      avatarPath: avatarSrc,
      postCount: posts.length,
    });
  } else {
    await generateTextOgCard({
      outFile: path.join(OG_DIR, 'home.jpg'),
      avatarBuf,
      title: 'benlackey.com',
      subtitle: `${posts.length.toLocaleString()} posts · Wide Open Web feed`,
      excerpt: SITE_DESCRIPTION,
    });
  }

  // Assign OG images: bespoke 1200x630 cards for latest posts; direct lead JPEG or home.jpg for older archive
  for (let i = 0; i < posts.length; i++) {
    const post = posts[i];
    if (i < BESPOKE_OG_LIMIT) {
      const ogOut = path.join(OG_DIR, `${post.slug}.jpg`);
      let generated = false;
      if (post.firstImageSrcPath && fs.existsSync(post.firstImageSrcPath)) {
        try {
          await generateImageOgCard(post.firstImageSrcPath, ogOut);
          generated = true;
        } catch {
          // fall back to text card
        }
      }
      if (!generated) {
        await generateTextOgCard({
          outFile: ogOut,
          bgPath: ogBgPath,
          avatarBuf,
          title: post.title,
          subtitle: `benlackey.com · ${post.dateShort}`,
          excerpt: post.excerpt,
        });
      }
      post.ogImageUrl = `${SITE_URL}/og/${post.slug}.jpg`;
      post.ogImageWidth = 1200;
      post.ogImageHeight = 630;
    } else if (post.firstImage && /\.jpe?g$/i.test(post.firstImage)) {
      post.ogImageUrl = post.firstImage.startsWith('http')
        ? post.firstImage
        : `${SITE_URL}${post.firstImage}`;
      post.ogImageWidth = null;
      post.ogImageHeight = null;
    } else if (post.firstImageSrcPath && /\.jpe?g$/i.test(post.firstImageSrcPath)) {
      const rel = path.relative(ROOT, post.firstImageSrcPath).split(path.sep).join('/');
      post.ogImageUrl = `${REPO_RAW_BASE}/${encodeGithubPath(rel)}`;
      post.ogImageWidth = null;
      post.ogImageHeight = null;
    } else {
      post.ogImageUrl = `${SITE_URL}/og/home.jpg?v=3`;
      post.ogImageWidth = 1200;
      post.ogImageHeight = 630;
    }
  }

  // Write static assets & search index
  fs.writeFileSync(path.join(DIST_DIR, 'styles.css'), CSS);
  fs.writeFileSync(path.join(DIST_DIR, 'app.js'), CLIENT_JS);

  const searchIndex = posts.map((p) => ({
    t: p.title,
    d: p.dateShort,
    u: p.url,
    s: p.excerpt,
  }));
  fs.writeFileSync(path.join(DIST_DIR, 'search-index.json'), JSON.stringify(searchIndex));

  // Write paginated feed pages (/, /page/2/, ...)
  const totalPages = Math.max(1, Math.ceil(posts.length / POSTS_PER_PAGE));
  for (let page = 1; page <= totalPages; page++) {
    const slice = posts.slice((page - 1) * POSTS_PER_PAGE, page * POSTS_PER_PAGE);
    const html = renderFeedPage(slice, posts.length, page, totalPages, identity);
    if (page === 1) {
      fs.writeFileSync(path.join(DIST_DIR, 'index.html'), html);
    } else {
      const pageDir = path.join(DIST_DIR, 'page', String(page));
      fs.mkdirSync(pageDir, { recursive: true });
      fs.writeFileSync(path.join(pageDir, 'index.html'), html);
    }
  }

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

  fs.writeFileSync(path.join(DIST_DIR, '404.html'), render404Page(posts, identity));
  fs.writeFileSync(path.join(DIST_DIR, 'rss.xml'), renderRss(posts));
  fs.writeFileSync(path.join(DIST_DIR, 'identity.vcf'), renderVCard(identity));
  fs.writeFileSync(path.join(DIST_DIR, 'identity', 'qr.svg'), renderQrSvg(`${SITE_URL}/identity.vcf`));
  const cardDir = path.join(DIST_DIR, 'card');
  fs.mkdirSync(cardDir, { recursive: true });
  fs.writeFileSync(path.join(cardDir, 'index.html'), renderShareCardPage(identity));
  fs.writeFileSync(path.join(cardDir, 'manifest.webmanifest'), renderShareCardManifest(identity));
  const wellKnownDir = path.join(DIST_DIR, '.well-known');
  fs.mkdirSync(wellKnownDir, { recursive: true });
  fs.writeFileSync(
    path.join(wellKnownDir, 'wow-identity.json'),
    renderWowIdentityJson(identity)
  );

  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`Built benlackey.com static site: ${posts.length} posts (${totalPages} pages) rendered into dist/ in ${elapsed}s`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
