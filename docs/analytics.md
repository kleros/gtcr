# Analytics

Curate counts how it is used with [PostHog](https://posthog.com) (EU cloud), without cookies, and counts what AI agents read. People can turn it off on [/privacy](https://curate.kleros.io/privacy).

Nothing is counted until `REACT_APP_POSTHOG_KEY` is set, and then only on `curate.kleros.io` and `curate.kleros.builders`. The edge functions are deployed with the site and send nothing before that.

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

Set the key last: the privacy notice promises what the other steps arrange. The settings below are named as PostHog, Netlify and Cloudflare named them in December 2026.

0. **A first count of agents**, before anything is switched on, to compare with later: Netlify → _Analytics & metrics_ → _Observability_, by _User agent category_ (not on every plan), or Cloudflare → _AI Crawl Control_ → _Metrics_ (on every plan, the last 24 hours, one zone per domain).
1. **Organisation.** Create it on [PostHog's EU cloud](https://eu.posthog.com/signup): check that _Data region_ says _European Union_, because it cannot be changed later. In the set-up screens, take the free plan and install nothing.
   - Two owners, each with two-factor sign-in turned on. Only paid plans can require it, so read the _2FA_ column under _Settings_ → _Organization_ → _Members_, also when somebody joins. Invite only people who work with the numbers.
   - No card. Without one the free plan stops at its limit instead of billing. A card would also move retention from one year to two, and the notice says one.
   - _Settings_ → _Organization_ → _General_: **Enable PostHog features that use third-party AI services** off (it starts on), and **Enable AI training on anonymized data** off (it starts off in the EU).
2. **Contract.** _Settings_ → _Organization_ → _Legal documents_ → _New_ → _Data Processing Agreement_. The text on [posthog.com/dpa](https://posthog.com/dpa) is a preview; the one to sign comes from the app. Counsel reads it first: 1.1.14 on what PostHog may do with the data, and 10.2, which allows processing outside the EU. The notice says so.
3. **Project.** One project for every Kleros site (the free plan has one), told apart by the `app` property. In its settings:
   - _Web analytics_ → **Enable cookieless tracking**: on, then **Save**. While it is off, PostHog drops every event from a browser and they are lost; agents' reads still arrive.
   - _Privacy_ → **Discard client IP data**: on (it starts on in the EU).
   - Autocapture, heatmaps, session replay, surveys, error tracking and web vitals: off, and no experiments. The code Curate loads cannot run them; the settings cover the other sites. Curate's own clicks still arrive.
   - _Customization_ → _Date & time_: the time zone and the first day of the week, now and for good. A visitor becomes a new one at midnight in that zone.
   - No destinations, exports or integrations.
   - Another Kleros site that sends events here puts its own name first in `$raw_user_agent`, as `event-sink.ts` does. PostHog tells sites apart by `kleros.io` only, so without it a visitor would have the same id on both.
4. **Netlify's page-speed script.** Netlify adds `/.netlify/scripts/rum` to every page. It sends Netlify the full path, so on a profile the person's address, with the browser, the system and the screen size, and our opt-out does not reach it. Turning it off is the safer choice:
   - _Analytics & metrics_ → _Real User Monitoring_ → _Disable Real User Monitoring_, at the bottom of the page. Its charts go at once.
   - `curl -s https://curate.kleros.io/ | grep -c netlify-rum` must print 0. If it does not, deploy again.
   - Remove "Page speed, measured by Netlify" from the notice and change its date, and close point 4 of the record.
   - Cloudflare has a script of the same kind: _Analytics & Logs_ → _Web Analytics_ must not list the two domains, or show it as disabled.
5. **Counsel** approves the notice and the record. The notice is public a few minutes after the merge.
6. **The key.** In Netlify, _Project configuration_ → _Environment variables_ → _Add a variable_ → _Add a single variable_ (the new dashboard has it under _Manage_ → _Keys and secrets_):
   - Name `REACT_APP_POSTHOG_KEY`, all scopes. The app needs _Builds_ and the edge functions _Functions_.
   - _Different value for each deploy context_, and fill in **Production** only. The value is the project's token in PostHog (_Settings_ → _Project_ → _General_ → _Project token_, `phc_…`), never a `phx_` or `phs_` key.
   - Leave **Contains secret values** unticked, and answer _Save without marking as secret_. The token is public, it is in the site's code, and marking it cannot be undone.
   - Then _Deploys_ → _Trigger deploy_ → _Deploy project_: a changed variable reaches neither the app nor the edge functions before that.

If counsel says no to PostHog, the fallback is Matomo Cloud: see [Changing the service](#changing-the-service).

### Check it

The deploy's summary says "3 edge functions deployed". Their logs are empty even when all is well.

In a private window, without Do Not Track:

- Open Curate. Within about ten seconds there is a `POST /k7/e/` that answers 200. A few minutes later PostHog's _Activity_ → _Events_ shows a `$pageview` (as "Pageview") with `app: curate`, `actor: human`, a `$pathname` such as `/browse` and no `$ip`. Do not go by _Live_: it also shows events that PostHog then drops.
- Browser storage holds no cookie and no entry of PostHog's.
- Open Curate twice on the office network, then once more in the **same browser of the same computer** on a phone's hotspot, and compare `distinct_id` in _Events_. The first two must be equal and the third different. Otherwise the visitor's address does not reach the relay: look for _Remove visitor IP headers_ in Cloudflare (_Rules_ → _Settings_ → _Managed Transforms_), which takes `cf-connecting-ip` away. Another device proves nothing, because its browser alone gives it another id.
- Turn the switch on `/privacy` off: no more requests.

Then the agents. Each of these must appear as an `$http_log` event, and an ordinary browser must not:

```sh
curl https://curate.kleros.io/llms.txt
curl https://curate.kleros.io/skills/kleros-curate/SKILL.md
```

- Claude Code: "Read https://curate.kleros.io/llms.txt".
- ChatGPT's agent, Claude in Chrome and a Playwright script. Note which are seen and as what: this is the test the plan's agent numbers rest on.

If something is missing:

- `/k7/e/` answers 404: the key has not reached the edge functions (its scope, or no deploy since), or the page is not on one of the two domains.
- An HTML page with a `cf-mitigated` header: Cloudflare stopped it. Look at _Security_ → _Analytics_ → _Events_, and in _Security_ → _Settings_ at _Bot fight mode_ and the policies for AI crawlers and agents. A `curl` from a laptop can pass where an agent on a server does not.
- `cf-cache-status: HIT` on `/llms.txt`: Cloudflare answered from its cache, and the read was not logged. No cache rule should cover pages, `.txt` or `.md`.
- _Events_ stays empty though `/k7/e/` answers 200: cookieless tracking was not saved. _Data management_ → _Ingestion warnings_ says so.

The gate in `agent-log.ts` is wide on purpose: besides named agents it takes in scripts and anything Netlify cannot name, since Netlify documents `Claude-User/` and Claude Code sends `Claude-User (…`. Of those it cannot name (`other`, `none`), one that asks for a page the way a browser does is left out, because a person may be using it (the same goes for `tooling;general`, which is any name with "bot" in it, such as a Cubot phone's); so is anything that sends Do Not Track or Global Privacy Control. After two to four weeks, look at `agent_category` against `$raw_user_agent` and drop the categories that hold no agents. Compare the volume with the free plan and the pages' load times with those before, and decide then whether to go on.

### Turning it off

1. Delete `REACT_APP_POSTHOG_KEY` in Netlify and deploy again. Without a deploy nothing changes; after it, tabs still open are stopped too, because the relay answers only while there is a key.
2. If it cannot wait, or the site is broken: _Deploys_ → a deploy from before the key → _Publish deploy_, then _Lock to stop auto publishing_, or the next merge brings the new version back. A deploy keeps the key it was built with, so do not go back to one that had it.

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

`$http_log` is an agent's read: the user agent as sent, the page or file (`$pathname`), the host, the chain and the list where the path has them, `method`, `accept`, Netlify's `agent_category`, and `signature_agent_present`, which says that the request carries a `Signature-Agent` header, not that anyone verified it. No IP address is sent. PostHog works out the agent's name (`$virt_bot_name`) from the user agent.

Accepted entries and won challenges are not events. They happen on chain, days later, and the indexer has them.

## Dashboards

Filter every one by `app = curate`: other Kleros sites share the project.

1. **Everything by `actor`.** Agents only show here if they run a browser or are named in `$http_log`.
2. **Submitting and challenging** (`actor = human`), as funnels. Break down by `kind`, with _Breakdown attribution_ at _All steps_: a person who opened both kinds of list is then counted in each.
   - Submitting: `submit_started` → `submit_ready` → `transaction_initiated` → `transaction_confirmed`, with `action = submit` on the last two.
   - Challenging: `entry_viewed` → `transaction_initiated` → `dispute_created`, with `action = challenge` on the transaction only, not on the whole funnel: the first step has no action.
3. **Agent files read each week.** The total count of `$http_log` by _Bot name_ (`$virt_bot_name`), where `$pathname` is `/llms.txt`, `/.well-known/llms.txt`, `/llms-full.txt`, `/curate-agent-context.md` or starts with `/agent` or `/skills`. Claude Code shows as "Claude User". An agent PostHog does not know has no name: look at `$raw_user_agent`.
4. **Visits sent by AI assistants.** Unique visitors of `$pageview` (`actor = human`) by `$referring_domain`: `chatgpt.com`, `claude.ai`, `www.perplexity.ai`, `gemini.google.com`, `copilot.com`, `copilot.microsoft.com`. Not a count of page views: every page of a visit names the same host. A plain count of hosts, not a campaign report: `utm_source` is never sent. It is a minimum: apps, and most links from Claude, name no referrer.

Round what you publish to the nearest ten, never filter down to one visitor, and put these limits on each dashboard:

> - Agents driving a person's own browser count as people.
> - Agents that follow Curate's skill and call the contracts or the indexers directly never touch this site.
> - PostHog's names for agents are new and may change.
> - A visitor lasts one day, so a week's visitors are the sum of its days.

Also good to know:

- People who opted out, send Do Not Track or Global Privacy Control, or block scripts are not counted, nor is a visit that ends before the page has settled (up to about five seconds after it loads).
- Time on a page is the time its tab was open, not the time somebody read. Leaving a tab and coming back is not a new view.
- The last step of each funnel is a minimum: a tab closed before the transaction is mined does not report it. The indexer has the true number.
- A visitor is one browser, on one network and one of the two domains, for one day. Two people behind the same office network with the same kind of browser, system and device are one, and so are, now and then, two on neighbouring addresses, because the end of the address is cut. The same person tomorrow is a new visitor. Returning visitors, countries and replays are not available.
- "Unique" on `$http_log` counts kinds of agent, not agents.
- The free plan holds a million events a month for a year, for every Kleros site together. `$http_log` counts towards it.
- Each event and each agent's read is one edge function call, which Netlify counts against its own allowance: one to two million a month on its older plans, web requests on the newer ones. PostHog's limit comes first.

## Adding to the app

- Call `track()` once the thing has happened. Add the event to `EVENT_NAMES` and to the table above (a test compares them).
- Never pass an address of a person, a transaction hash, an entry, a file name or anything typed. The types leave little room for them; keep it so. `registry` is plain text: pass it only the list's contract.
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

Reasons to: counsel says no, the free plan is too small, PostHog drops cookieless counting, or its terms change for the worse.

`track()` and every call to it stay as they are. For Matomo, or another service:

- `src/utils/event-sink.ts`: write another `openSink`.
- `src/utils/analytics-privacy.ts`: change `INGESTION`.
- `event-relay.ts` and `agent-log.ts`: change the path and the shape of what is sent. The gates and the address cutting stay.
- The notice and the record name the service.

## Why it is built this way

- **A relay of our own, not PostHog's managed proxy.** A CNAME would send PostHog the whole IP address, which it makes the visitor's id from. The CNIL asks for at least the last byte to be removed, and our edge function is the only place that can do it first.
- **No user agent for people.** PostHog needs one to tell visitors apart, but a phone's can name its model and build. So it gets one made up from the browser, its main version, the system and the device type, which the event holds anyway.
- **Our own click and page tracking.** PostHog's sends each element with everything around it, attributes and text included. Ours sends a label or a destination.
- **No IP address for agents.** With it PostHog could also spot agents that use a browser's user agent, by their network. Those are often a person's own computer, so less leaves this way.
- **The landing page and both domains are counted.** They are the same site to a visitor.
