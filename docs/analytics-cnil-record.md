# Audience measurement without consent: the record

Curate's first stage of analytics, held against the CNIL's criteria for audience measurement that needs no consent banner ([self-assessment](https://cnil.fr/sites/default/files/2025-07/outil_d_auto-evaluation_mesure_d_audience.pdf), [guidance](https://www.cnil.fr/fr/cookies-solutions-pour-la-mesure-daudience)). Written on 24 December 2026 by the developers, not by a lawyer. **Counsel has not approved it yet.** [analytics.md](./analytics.md) describes the set-up.

- **Controller:** Coopérative Kleros (to be confirmed by counsel). **Processor:** PostHog, EU cloud, Frankfurt. **Host:** Netlify, behind Cloudflare.
- **Basis proposed:** the exemption in Article 82 of the French Data Protection Act for reading and writing on the device; legitimate interest, GDPR Article 6(1)(f), for the rest.

| Criterion                                                                        | What Curate does                                                                                                                                                                                                 | Met                              |
| -------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| Only audience measurement, for the publisher alone                               | Counts pages, features used and steps completed, to find what works and what blocks people. No advertising, no A/B tests, no matching with other data                                                            | Yes                              |
| No campaign tracking; referrer cut to its host                                   | `utm_*` and click ids are never sent, nor the referring page. Visits from ChatGPT, Claude and Perplexity are counted by host                                                                                     | Yes, open point 1                |
| Header data reduced                                                              | The browser by name and main version, the system and the kind of device by name. The user agent itself is never sent: some name the phone's model                                                                | Yes                              |
| At most three kinds of event: a page seen, a feature used, load, scroll and time | Page views; clicks by label or destination, and named steps; time and scroll                                                                                                                                     | Yes                              |
| No import of customer or campaign ids                                            | None exists                                                                                                                                                                                                      | Yes                              |
| No identifier across sites                                                       | PostHog's visitor id mixes in the domain. It lasts one day                                                                                                                                                       | Yes                              |
| IP address cut by its last byte at least                                         | The relay cuts IPv4 to 24 bits and IPv6 to 48 before PostHog. Agents' reads carry none                                                                                                                           | Yes                              |
| No personal data from forms                                                      | Typing is never read. Buttons that hold an address, a balance, an entry or a file name are left out                                                                                                              | Yes                              |
| Location no finer than the city                                                  | None is worked out (`$geoip_disable`)                                                                                                                                                                            | Yes                              |
| Anonymous statistics, to the nearest ten; nobody singled out                     | PostHog shows single events and does not round. We round what we publish, forbid looking at one visitor, and limit access                                                                                        | **In part**, open points 2 and 3 |
| No session replay                                                                | Not in the code that is loaded, and off in the project                                                                                                                                                           | Yes                              |
| Processor under contract, no reuse, no pooling                                   | PostHog's agreement, to be signed before the key is set                                                                                                                                                          | **To do**                        |
| People are told and can object                                                   | [/privacy](https://curate.kleros.io/privacy), linked in every footer, has the switch, and it is remembered. Do Not Track and Global Privacy Control count as a no. So does a browser that would not remember one | Yes                              |
| Trackers up to 13 months, data up to 25                                          | No tracker. Data: one year on the free plan (up to two months more until PostHog's monthly clean-up, and two weeks in backups)                                                                                   | Yes                              |
| Checks outside the EU                                                            | Data stays in Frankfurt. PostHog is a US company: see its agreement for access from there                                                                                                                        | **To check**                     |

**What touches the device.** No cookie and no identifier. As it starts, PostHog's client writes one test entry to `localStorage` (`__mplssupport__`) and removes it at once, and it looks for opt-out and identity entries that are never there. Curate stores one entry of its own, `curate-analytics-off`, only when a person turns counting off. The kind of browser, system and device, the page and the referrer are read to be sent.

## Open points for counsel

1. **AI referrals.** One dashboard counts visits by referring host. A plain count of hosts seems within the criteria; anything closer to "which channel brings customers" is not.
2. **Single events.** The people with access to the project can open one event and the others of that visitor's day. The criteria describe aggregated statistics. Is limiting access and publishing only rounded totals enough, or is a documented anonymity analysis needed?
3. **Transactions are public.** `transaction_initiated` and `transaction_confirmed` say what was done, on which list, and when. Someone with access could match the time with the blockchain and so tie that visitor's day to a wallet. The submit and challenge funnels need these events. The notice says this openly, and the rule is not to do it. If that is not enough, these two events and `dispute_created` have to go.
4. **Netlify's page-speed script** runs on every page outside our switch, and sends Netlify the full path, a profile's address included. It stores nothing, but it is a script that makes the browser send data, so the same test applies to it. We recommend turning it off before the key is set.
5. **Kleros assesses itself.** The CNIL no longer lists approved tools, so nobody has checked PostHog's set-up but us.

If the answer is no, the choices are a consent banner, or Matomo Cloud in its exempt configuration.

## Before the key is set

- [ ] Counsel approves the notice and this record.
- [ ] The processing agreement is signed; reuse and transfers are checked in it.
- [ ] The project's settings match [analytics.md](./analytics.md#turning-it-on).
- [ ] The processing is entered in the register (GDPR Article 30).
- [ ] Netlify's page-speed script is off, or counsel accepts it as the notice describes it.
