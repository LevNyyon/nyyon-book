// The calls page: opens the call named in the address.
const open = document.getElementById(decodeURIComponent(location.hash.slice(1))); if (open?.matches('details')) { open.open = true; open.scrollIntoView(); }
for (const b of document.querySelectorAll('[data-copy]')) b.onclick = async () => { await navigator.clipboard.writeText(b.dataset.copy); const was = b.textContent; b.textContent = 'Copied'; setTimeout(() => b.textContent = was, 1500); };
