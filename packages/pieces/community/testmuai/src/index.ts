import { createPiece, PieceCategory } from '@activepieces/pieces-framework';
import { testmuaiAuth } from './lib/common/auth';
import { runKaneaiTestRun } from './lib/actions/kaneai/run-kaneai-test-run';
import { getHyperexecuteJobStatus } from './lib/actions/kaneai/get-hyperexecute-job-status';
import { createSession } from './lib/actions/browser-cloud/create-session';
import { navigate } from './lib/actions/browser-cloud/navigate';
import { snapshotPage } from './lib/actions/browser-cloud/snapshot-page';
import { clickElement } from './lib/actions/browser-cloud/click-element';
import { typeText } from './lib/actions/browser-cloud/type-text';
import { getText } from './lib/actions/browser-cloud/get-text';
import { takeScreenshot } from './lib/actions/browser-cloud/take-screenshot';
import { executeScript } from './lib/actions/browser-cloud/execute-script';
import { releaseSession } from './lib/actions/browser-cloud/release-session';
import { runAgentTestingSuite } from './lib/actions/agent-testing/run-agent-testing-suite';
import { getAgentTestingSuiteResults } from './lib/actions/agent-testing/get-agent-testing-suite-results';

export const testmuai = createPiece({
  displayName: 'TestMu AI (Formerly LambdaTest)',
  description:
    'Run KaneAI test runs, drive real cloud browsers with Browser Cloud, and test your AI agents with Agent Testing on TestMu AI (formerly LambdaTest).',
  minimumSupportedRelease: '0.36.1',
  logoUrl: 'https://www.testmuai.com/logo.png',
  categories: [PieceCategory.DEVELOPER_TOOLS],
  authors: ['harishrajora'],
  auth: testmuaiAuth,
  actions: [
    runKaneaiTestRun,
    getHyperexecuteJobStatus,
    createSession,
    navigate,
    snapshotPage,
    clickElement,
    typeText,
    getText,
    takeScreenshot,
    executeScript,
    releaseSession,
    runAgentTestingSuite,
    getAgentTestingSuiteResults,
  ],
  triggers: [],
});
