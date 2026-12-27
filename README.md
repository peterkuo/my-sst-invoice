# MY SST 8%/6% Invoice

An offline Malaysia SST (Sales & Service Tax) invoice breakdown calculator and printable A4 tax invoice generator for desktop and mobile browsers (`data-region="MY"`).

- **Public directory**: [Apps by TaiOne](https://peterkuo.github.io/webApps/)
- **Legal scope**: Malaysia SST 2025–2026 (Service Tax 8% standard / 6% F&B & telecom; Sales Tax 10% standard / 5% essential goods; optional 10% F&B service charge) per the Royal Malaysian Customs Department (RMCD). For local estimation and invoice drafting reference only — not formal tax or legal advice.
- **Precision & privacy**: All amounts are computed locally in integer sen (`1 MYR = 100 sen`) with zero rounding discrepancy, UTC-safe due-date arithmetic, UTF-8 BOM CSV export with formula-injection protection, and zero server uploads.

## Page views

On the official site, [GoatCounter](https://www.goatcounter.com/help/privacy) counts online page visits under the fixed path `/my-sst-invoice/`. It excludes URL parameters, fragments, user input, and actions. Local previews, offline launches, and downloaded files skip counting.

## Updates and offline use

Browser tabs check for a new release each time you open or reload the page. An installed app keeps a separate copy; use **? → Check for updates and install** inside the installed app to upgrade. Both modes work offline using their last complete copy.

With the page focused, press `Ctrl+S`, `⌘S`, or click **? → Download offline HTML** to save a self-contained single-file HTML copy.

Beta release supports Bahasa Melayu (`ms`) and English (`en`), with automatic primary-language fallback to `en`.

## Development

Use Node.js 22.15+ or 24+ and Git from the project root:

```sh
node tools/prepare-preview.mjs
node --test tools/verify.mjs
node tools/preview.mjs
```

## Author and license

I write under the pen name TaiOne, which sounds like Taiwan. If these little tools make your day a bit easier, I hope they’ll bring Taiwan a little closer to your heart.

[MIT License](LICENSE) · [Handoff](docs/HANDOFF.md)
