// The page around everything. Styles are in public/book.css, so a page is only its words.
import { esc, js } from './util.js';

const FAVICON = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#0A0A0A"/><path fill="none" stroke="#FAFAF9" stroke-width="5" d="M14 18h36v32H14zM14 28h36M24 12v10M40 12v10"/></svg>')}`;

export const page = ({ title, description = '', body, cls = '', data, script, status = 200, index = false }) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title>${description ? `<meta name="description" content="${esc(description)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">` : ''}${index ? '' : '<meta name="robots" content="noindex">'}
<link rel="icon" href="${FAVICON}"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet"><link rel="stylesheet" href="/book.css"></head>
<body class="${cls}">${body}${data ? `<script>window.DATA=${js(data)}</script>` : ''}${script ? `<script type="module" src="/${script}"></script>` : ''}</body></html>`,
{ status, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'referrer-policy': 'same-origin', 'x-content-type-options': 'nosniff', 'permissions-policy': 'camera=(), microphone=(), display-capture=()' } });

// the name in the corner is the owner's, from the setup page
export const top = (S, right = '') => `<header class="top"><a class="brand" href="/"><span>${esc(S.company || S.name || 'Bookings')}</span></a>${right}</header>`;
export const plain = (S, { title, text, link, status = 200 }) => page({ title, status, cls: 'solo', body: `${top(S)}<main class="center"><h1>${esc(title)}</h1><p>${esc(text)}</p>${link ? `<a class="btn" href="${esc(link.url)}">${esc(link.label)}</a>` : ''}</main>` });
const ZONES = Intl.supportedValuesOf('timeZone');
export const zones = tz => [...(ZONES.includes(tz) ? [] : [tz]), ...ZONES].map(z => `<option value="${esc(z)}"${z === tz ? ' selected' : ''}>${esc(z.replace(/_/g, ' '))}</option>`).join('');
