# zynaps.site

The website of **Synapse**, the browser. Remade on 2026-12-26 at the owner's request: Synapse X, Synapse Y, SynapseVPN,
SynapseWAVEs and the old Synapse Browser tab are gone from it; don't bring them back. Their release repositories are untouched.

## How it's built
- Static files, no build step: `index.html`, `privacy/`, `terms/`, `404.html`, `style.css`, `site.js`, `logo.svg`, `icon.svg`, `img/`.
- The download is live: `site.js` asks the GitHub API for the newest release of `zynaps-site/SynapseBrowser-releases` and points every `a[data-download]` at its `Synapse-Setup-*.exe`, with the version and SHA-256. Without an answer the links lead to the release's page. A new release needs no change here.
- `privacy/` and `terms/` have the texts of `browser/src/legal.syn` in `synapse-core`: change both together.
- The figures on the front page are measured; measure again before changing them.
- Hosted on **GitHub Pages** from `main`. `CNAME` = `zynaps.site`, HTTPS enforced. Pushing to `main` updates the site within about a minute.
- DNS at Namecheap: four A records to GitHub (185.199.108–111.153) and `www` CNAME to `davidtg08.github.io`.
- Always `git pull` before editing: the site is edited from more than one computer.

## Accounts
- `account/` is the page for signing up, signing in and the profile. The service is in `synapse-core`, in `account/`, and runs on Supabase; its README says how to try both on one PC.
- An account is optional, and always has an authenticator. From 0.2.1 the browser signs in too: settings go along and each PC's bookmarks are kept only if the user turns that on. The account pages in the browser (`browser/src/hub.syn` there) say and look the same; change both.
- The page makes its own QR code (`account/qr.js`): an authenticator's secret goes to no other service. Build the page with DOM calls only; its policy refuses HTML from text.

## Look
- After mintlify.com's layout: white, hairline frame, serif headline, black square buttons, pale cards, flowing green lines. The logo, wave, text and pictures are Synapse's own; take none of Mintlify's.
- Inter and Newsreader from Google Fonts.
- The waves in `site.js` move only while seen, and not under `prefers-reduced-motion`.

## Security
- Each page has a Content-Security-Policy `<meta>`: no inline scripts or styles, and only the services it names. A new outside service has to be added there, and to the privacy page.
- `.well-known/security.txt` gives `support@zynaps.site` as the security contact; renew its `Expires` date before 2027-11-02.
- Secret scanning + push protection are on for zynaps-site, SynapseVPN-releases, SynapseX-releases, SynapseWAVEs-releases and SynapseBrowser-releases.
- DNS at Namecheap also has (keep these — don't delete them): DNSSEC on; CAA `0 issue "letsencrypt.org"` (GitHub Pages certs come from Let's Encrypt); DMARC TXT on `_dmarc`; TXT `_github-pages-challenge-DavidTG08` (keeps zynaps.site verified on GitHub, so nobody else can claim it on GitHub Pages).
