export const HUB_URL_BY_REGION: Record<string, string> = {
  us: 'https://hub.lambdatest.com/wd/hub',
  eu: 'https://eu-hub.lambdatest.com/wd/hub',
};

export const DEFAULT_CAPABILITIES: Record<string, unknown> = {
  browserName: 'Chrome',
  browserVersion: 'latest',
  platformName: 'Windows 11',
};

export const ELEMENT_KEY = 'element-6066-11e4-a52e-4f735466cecf';

export const REQUEST_TIMEOUT_MS = 120000;

export const TEST_MANAGER_API_URL = 'https://test-manager-api.lambdatest.com';
export const HYPEREXECUTE_API_URL = 'https://api.hyperexecute.cloud';
export const HYPEREXECUTE_JOB_URL =
  'https://hyperexecute.lambdatest.com/hyperexecute/task?jobId=';

export const AGENT_TESTING_API_URL = 'https://agent-testing.lambdatest.com';
export const AGENT_TESTING_UI_URL =
  'https://agent-to-agent.lambdatest.com/agent-ui/agent';

export const AUTOMATION_API_URL = 'https://api.lambdatest.com/automation/api/v1';

export const DEFAULT_WAIT_SECONDS = 480;
export const HYPEREXECUTE_POLL_MS = 15000;
export const AGENT_TESTING_POLL_MS = 10000;
