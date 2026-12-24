---
tags: [reference, glossary]
---
# References and Glossary

## References
- Spec: `docs/superpowers/specs/2026-12-23-date-night-planner-v2-design.md`
- Security review: `docs/superpowers/specs/2026-12-23-date-night-planner-v2-security-review.md`
- v1: the single-file invite that v2 grew out of (not part of this repo's history).
- Cloudflare Durable Objects: https://developers.cloudflare.com/durable-objects/
- Cloudflare Turnstile: https://developers.cloudflare.com/turnstile/
- Google Maps URLs (no key): https://developers.google.com/maps/documentation/urls/get-started
- WhatsApp click-to-chat: `https://wa.me/<number with country code, digits only>?text=<encoded text>`

## Glossary
| Term | Meaning |
|---|---|
| owner | Whoever holds `OWNER_KEY`; can create plans, load the Codex login, delete any plan |
| host / guest | The two people in a plan; the host created it and can delete it |
| Catalyst | The AI member |
| proposal | A pending add, edit or remove on a stop or the details |
| needs / approvals | The people who must say yes / those who have |
| agreed | The approved version of a stop |
| PlanDO / KeeperDO | The Durable Object per plan / the one that holds the Codex login |
| ask | A message that calls Catalyst (✨ or `@Catalyst`); Catalyst must reply |
| check | Catalyst reading the conversation; it may stay silent |
