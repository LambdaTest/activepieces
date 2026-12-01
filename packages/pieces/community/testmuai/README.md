# TestMu AI (formerly LambdaTest) piece for Activepieces

Use [TestMu AI](https://www.testmuai.com/) from [Activepieces](https://www.activepieces.com/) flows and AI agents:

- **KaneAI**: run a saved KaneAI test run on HyperExecute and check the result.
- **Browser Cloud**: start a real cloud browser and drive it step by step (navigate, click, type, read, screenshot).
- **Agent Testing**: run a saved Agent Testing suite against your chat, voice, phone or IVR agent and read the results.

## Install

The piece is published on npm as `@testmuai/piece-testmuai`.

1. In Activepieces, open **Platform Admin → Pieces** and click **Install Piece**.
2. Keep **NPM Registry**, enter `@testmuai/piece-testmuai` and the version, and install.
3. Add a **TestMu AI** step to a flow and create a connection.

Installing pieces from npm works on self-hosted Activepieces (Community and Enterprise). On Activepieces Cloud it depends on your plan; the free plan doesn't allow custom pieces.

## Connection

Use your TestMu AI username and access key from your [profile page](https://accounts.lambdatest.com/detail/profile). The same connection works for all three products; your account needs access to each product you use.

**Browser Cloud Region** (US or EU) only affects the browser actions.

## Actions

| Action | What it does |
| --- | --- |
| Run KaneAI Test Run | Starts a saved KaneAI test run on HyperExecute. Returns the web (`jobId`) and mobile (`appJobId`) job IDs and links. With **Wait for Completion** on, it polls until the jobs finish and returns `succeeded`. |
| Get HyperExecute Job Status | Status of a HyperExecute job, for example to poll a long run in a loop. |
| Create Browser Session | Starts a cloud browser and returns a `sessionId`. |
| Navigate | Opens a URL and returns a numbered snapshot of the page's interactive elements. |
| Snapshot Page | Re-scans the current page. |
| Click Element / Type Text | Acts on an element by its snapshot number and returns a fresh snapshot. |
| Get Text | Reads text from an element or the whole page. |
| Take Screenshot | Saves a PNG of the viewport. |
| Execute Script | Runs JavaScript in the page. |
| Release Browser Session | Ends the session. Always run this when you're done. |
| Run Agent Testing Suite | Runs a saved suite. Chat projects need a workflow and run as a HyperExecute evaluation; phone, voice and IVR projects place **real phone calls**. Phone suites can wait for the verdict (`passed`). |
| Get Agent Testing Suite Results | Latest status, overall stats and per-call results of a suite. |

## Long runs

Activepieces stops a step after the instance's flow timeout (`AP_FLOW_TIMEOUT_SECONDS`, 600 seconds by default). The wait options default to 480 seconds. For longer KaneAI runs, leave **Wait for Completion** off and poll with **Get HyperExecute Job Status** in a loop with a Delay step.

## Development

The piece lives in the Activepieces monorepo, because pieces are bundled with the Activepieces framework at build time.

```bash
bun install
npm run build-piece testmuai
cd packages/pieces/community/testmuai && npx vitest run
```

To publish a new version, bump `version` in `package.json`, log in to npm with an account that can publish to the `@testmuai` scope, and run `npm run publish-piece testmuai` from the repository root.

## Support

Email [support@testmuai.com](mailto:support@testmuai.com).
