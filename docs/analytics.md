# Analytics

Curate counts how it is used with [PostHog](https://posthog.com) (EU cloud), without cookies, and counts what AI agents read. People can turn it off on [/privacy](https://curate.kleros.io/privacy).

Nothing runs until `REACT_APP_POSTHOG_KEY` is set, and then only on `curate.kleros.io` and `curate.kleros.builders`.

| Part               | Where                                                                                                   |
| ------------------ | ------------------------------------------------------------------------------------------------------- |
| What the app calls | `src/utils/analytics.ts`: `track(event, props)`                                                         |
| PostHog's client   | `src/utils/event-sink.ts`, loaded late and only where analytics runs                                    |
| Privacy rules      | `src/utils/analytics-privacy.ts` (paths, links, labels), `src/utils/analytics-click.ts` (clicks)        |
| Relay to PostHog   | `netlify/edge-functions/event-relay.ts`: takes the browser's events at `/k7/e/` and cuts the IP address |
| Agents' reads      | `netlify/edge-functions/agent-log.ts`, and `agent-log-signed.ts` for agents that look like a browser    |
| Notice and opt-out | `src/pages/privacy/index.tsx`                                                                           |
| Legal record       | [analytics-cnil-record.md](./analytics-cnil-record.md)                                                  |

## Turning it on

Set the key last: the privacy notice promises what the other steps arrange.

1. **Organisation.** Create it on [PostHog's EU cloud](https://eu.posthog.com), with two owners, two-factor sign-in required, and no card: without one the free plan stops at its limit instead of billing. Invite only people who work with the numbers.
2. **Contract.** Sign PostHog's data processing agreement. Check that PostHog may not use the data for itself, and what it says about access from outside the EU. If that applies, the notice needs a line about it.
3. **Project.** One project for every Kleros site (the free plan has one), told apart by the `app` property. In its settings:
   - _Web analytics_ → **Enable cookieless tracking**: on. While it is off, PostHog drops every event.
   - _IP data capture configuration_ → **Discard client IP data**: on.
   - Session replay, surveys, heatmaps, experiments and error tracking: off. The code Curate loads cannot run them; the settings cover the other sites.
4. **Netlify's page-speed script.** Netlify adds `/.netlify/scripts/rum` to every page. It sends Netlify the full path, so on a profile the person's address, with the browser, the system and the screen size, and our opt-out does not reach it. Turning it off is the safer choice (site overview → _Analytics & metrics_ → _Real User Monitoring_ → _Disable_). Then remove "Page speed, measured by Netlify" from the notice.
5. **Counsel** approves the notice and the record.
6. **The key.** In Netlify, set `REACT_APP_POSTHOG_KEY` to the project's API key (`phc_…`; it is public). Give it the **Builds** and **Functions** scopes (the edge functions read it as they run) and a value in the **Production** context only. Then deploy: a changed variable reaches neither the app nor the edge functions before that.

If counsel says no to PostHog, the fallback is Matomo Cloud: see [Changing the service](#changing-the-service).

### Check it

In a private window, without Do Not Track:

- Open Curate. Within about ten seconds there is a `POST /k7/e/` that answers 200, and PostHog's activity shows a `$pageview` with `app: curate`, `actor: human`, a `$pathname` such as `/browse` and no `$ip`.
- Browser storage holds no cookie and no entry of PostHog's.
- Open Curate from a second network. PostHog must show **two** visitors. If it shows one, the visitor's address does not reach the relay (`cf-connecting-ip`, which Cloudflare sets).
- Turn the switch on `/privacy` off: no more requests.

Then the agents. Each of these must appear as an `$http_log` event, and an ordinary browser must not:

```sh
curl https://curate.kleros.io/llms.txt
curl https://curate.kleros.io/skills/kleros-curate/SKILL.md
```

- Claude Code: "Read https://curate.kleros.io/llms.txt".
- ChatGPT's agent, Claude in Chrome and a Playwright script. Note which are seen and as what: this is the test the plan's agent numbers rest on.

The gate in `agent-log.ts` is wide on purpose: besides named agents it takes in scripts and anything Netlify cannot name, since Netlify documents `Claude-User/` and Claude Code sends `Claude-User (…`. Of those it cannot name (`other`, `none`), one that asks for a page the way a browser does is left out, because a person may be using it; so is anything that sends Do Not Track or Global Privacy Control. After two to four weeks, look at `agent_category` against `$raw_user_agent` and drop the categories that hold no agents.

## What is sent

Every event from a browser carries `app: curate`, `actor` (`human`, or `agent` for a browser that says it is a bot, a search engine's included), the page as a route (`$pathname`: `/address/:address`, never the address), the chain where the page or the action has one, the referring host, the browser by name and main version, and the system and device type by name. `event-sink.ts` lists every property; anything else PostHog's client adds is dropped before it leaves.

| Event                   | When                                                                                           | Says also                                    |
| ----------------------- | ---------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `$pageview`             | A page is opened (an old link counts once, as where it leads)                                  |                                              |
| `$pageleave`            | The tab is closed or left. Time and scroll of the page before are also on the next `$pageview` |                                              |
| `$autocapture`          | A button is pressed or a link followed                                                         | The label or the destination                 |
| `list_viewed`           | A list's page knows which kind of list it is                                                   | `kind`, `registry`                           |
| `entry_viewed`          | The same for an entry's page. Which entry is not sent                                          | `kind`, `registry`                           |
| `submit_started`        | The submit page opens                                                                          | `kind`, `registry`                           |
| `submit_ready`          | The submit form first passes its checks                                                        | `kind`, `registry`                           |
| `wallet_connected`      | A wallet connects                                                                              | `reconnected`: by itself, as the page loaded |
| `atlas_signed_in`       | Signing in to Atlas succeeds                                                                   |                                              |
| `upload_done`           | The files of an action are on IPFS                                                             | `kind`, `registry`, `action`                 |
| `transaction_initiated` | The wallet has sent a transaction                                                              | `kind`, `registry`, `action`                 |
| `transaction_confirmed` | It is mined and did not fail                                                                   | `kind`, `registry`, `action`                 |
| `dispute_created`       | A challenge is confirmed                                                                       | `kind`, `registry`, `action`                 |
| `launch_started`        | A list wizard opens on a chain it runs on                                                      | `kind`                                       |
| `guide_opened`          | The guide opens                                                                                |                                              |

A destination is the route on this site, the host on another of Kleros's, and `external` anywhere else: an entry links to its own website, and that name would tell which entry was read. `kind` is `standard` or `stake`. `registry` is the list's contract, never a person's address. `action` is one of `submit`, `challenge`, `remove`, `evidence`, `appeal`, `withdraw`, `execute`, `rewards`, `approve`, `deploy` and `govern`.

`$http_log` is an agent's read: the user agent as sent, the page or file (`$pathname`), `method`, `accept`, Netlify's `agent_category`, and `signature_agent_present`, which says that the request carries a `Signature-Agent` header, not that anyone verified it. No IP address is sent. PostHog works out the agent's name (`$virt_bot_name`) from the user agent.

Accepted entries and won challenges are not events. They happen on chain, days later, and the indexer has them.

## Dashboards

1. **Everything by `actor`.** Agents only show here if they run a browser or are named in `$http_log`.
2. **Submitting and challenging** (`actor = human`). Submitting: `submit_started` → `submit_ready` → `transaction_initiated` → `transaction_confirmed`, with `action = submit` on the last two. Challenging: `entry_viewed` → `transaction_initiated` → `dispute_created`, with `action = challenge`. Break down by `kind`.
3. **Agent files read each week.** `$http_log` by `$virt_bot_name`, where `$pathname` is `/llms.txt`, `/.well-known/llms.txt`, `/llms-full.txt`, `/curate-agent-context.md` or starts with `/agent` or `/skills`.
4. **Visits sent by AI assistants.** Unique visitors of `$pageview` by `$referring_domain`: `chatgpt.com`, `claude.ai`, `perplexity.ai`. Not a count of page views: every page of a visit names the same host. A plain count of hosts, not a campaign report: `utm_source` is never sent.

Round what you publish to the nearest ten, never filter down to one visitor, and put these limits on each dashboard:

> - Agents driving a person's own browser count as people.
> - Agents that follow Curate's skill and call the contracts or the indexers directly never touch this site.
> - PostHog's bot classifier is new: its Bots tab is in alpha and its names may change.

Also good to know:

- People who opted out, send Do Not Track or Global Privacy Control, or block scripts are not counted, nor is a visit that ends before the page has settled (up to about five seconds after it loads).
- A visitor is one browser on one network for one day. Two people behind the same office network with the same kind of browser, system and device are one, and so are, now and then, two on neighbouring addresses, because the end of the address is cut. The same person tomorrow is a new visitor. Returning visitors, countries and replays are not available.
- "Unique" on `$http_log` counts kinds of agent, not agents.
- The free plan holds a million events a month for a year, for every Kleros site together. `$http_log` counts towards it.
- Each event and each agent's read is one edge function call, which Netlify counts against its own monthly allowance.

## Adding to the app

- Call `track()` once the thing has happened. Add the event to `EVENT_NAMES` and to the table above (a test compares them).
- Never pass an address of a person, a transaction hash, an entry, a file name or anything typed. The types leave no room for them; keep it so.
- Put `PRIVATE_CLASS` on a control whose words would name a person, an amount they hold, an entry or a file.
- A new page goes in `PAGES` in `analytics-privacy.ts`. Until then it is counted as `/unknown`.
- Anything new that is sent changes the notice and the record too.

## Upgrading `posthog-js`

It runs on a page where people sign transactions, so treat each release as new code:

1. Take one that has been out for at least seven days. The Yarn version this repository pins has no setting for that, so check the date on npm.
2. Write the exact version in `package.json`, and move the three `@posthog/*` resolutions to the versions it asks for. CI and Netlify install from the lockfile only.
3. Run `yarn test src/utils/event-sink.test.tsx`. It runs the real client and fails if an event gains a property, if anything is stored, or if anything is sent elsewhere.
4. Read the changes to `module.slim.no-external`, the build Curate uses. It cannot download code, and holds no replay, survey, experiment or heatmap.

## Changing the service

`track()` and every call to it stay as they are. For Matomo, or another service:

- `src/utils/event-sink.ts`: write another `openSink`.
- `src/utils/analytics-privacy.ts`: change `INGESTION`.
- `event-relay.ts` and `agent-log.ts`: change the path and the shape of what is sent. The gates and the address cutting stay.
- The notice and the record name the service.

## Why it is built this way

- **A relay of our own, not PostHog's managed proxy.** A CNAME would send PostHog the whole IP address. The CNIL's criteria want it cut first, and our edge function is the only place that can.
- **No user agent for people.** PostHog needs one to tell visitors apart, but a phone's can name its model and build. So it gets one made up from the browser, its main version, the system and the device type, which the event holds anyway.
- **Our own click and page tracking.** PostHog's sends each element with everything around it, attributes and text included. Ours sends a label or a destination.
- **No IP address for agents.** With it PostHog could also spot agents that use a browser's user agent, by their network. Those are often a person's own computer, so less leaves this way.
- **The landing page and both domains are counted.** They are the same site to a visitor.
