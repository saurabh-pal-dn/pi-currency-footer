# pi-currency-footer

Pi extension that replaces the default footer with one showing AI costs in your local currency instead of US dollars.

## Features

- **Live exchange rates** via [Frankfurter API](https://frankfurter.dev) (free, no API key)
- **Daily caching** at `~/.pi/agent/exchange-rates.json` (refreshes every 24h)
- **10 built-in commands** with slash autocomplete: `/convert:INR`, `/convert:USD`, `/convert:EUR`, `/convert:GBP`, `/convert:JPY`, `/convert:AUD`, `/convert:CAD`, `/convert:CHF`, `/convert:CNY`, `/convert:KRW`
- **Any currency** supported — type `/convert:XYZ` for any ISO 4217 code
- **Offline fallback** — works without internet using cached/hardcoded rates
- **Status indicator** shows current exchange rate in footer

## Install

### From npm (recommended)

```bash
pi install pi-currency-footer
```

### From GitHub

```bash
pi install github:your-username/pi-currency-footer
```

### From local path

```bash
pi install ./pi-currency-footer
```

## Usage

Default currency is **INR** (Indian Rupees). Switch anytime:

```
/convert:USD    → US Dollars
/convert:EUR    → Euros
/convert:GBP    → British Pounds
/convert:JPY    → Japanese Yen
/convert:AUD    → Australian Dollars
/convert:CAD    → Canadian Dollars
/convert:CHF    → Swiss Francs
/convert:CNY    → Chinese Yuan
/convert:KRW    → Korean Won
/convert:SGD    → Singapore Dollars (any code works)
```

The footer shows token usage and cost in your chosen currency:

```
↑1.2k ↓0.5k ₹14.50                    claude-sonnet-4-20250514
```

## How it works

1. On startup, fetches latest USD exchange rates from Frankfurter API
2. Caches rates for 24 hours to avoid unnecessary API calls
3. Replaces pi's default footer with a custom one that multiplies USD cost by the selected rate
4. Listens for `/convert:XXX` commands to switch display currency

## License

MIT
