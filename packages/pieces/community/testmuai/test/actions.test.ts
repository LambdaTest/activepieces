import { HttpError, HttpMethod, HttpRequest, httpClient } from '@activepieces/pieces-common';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import { testmuaiApi } from '../src/lib/common/api';
import { testmuaiAuth } from '../src/lib/common/auth';
import { hyperexecute } from '../src/lib/common/hyperexecute';
import { runKaneaiTestRun } from '../src/lib/actions/kaneai/run-kaneai-test-run';
import { getHyperexecuteJobStatus } from '../src/lib/actions/kaneai/get-hyperexecute-job-status';
import { runAgentTestingSuite } from '../src/lib/actions/agent-testing/run-agent-testing-suite';
import { getAgentTestingSuiteResults } from '../src/lib/actions/agent-testing/get-agent-testing-suite-results';

const auth = { username: 'user', accessKey: 'key', region: 'us' };
const expectedAuthHeader = `Basic ${Buffer.from('user:key').toString('base64')}`;

function mockHttp(routes: Route[]) {
  const seen: HttpRequest[] = [];
  vi.spyOn(httpClient, 'sendRequest').mockImplementation(async (request) => {
    seen.push(request);
    const route = routes.find(
      (r) => r.method === request.method && r.match.test(request.url)
    );
    if (!route) {
      throw new Error(`unexpected request ${request.method} ${request.url}`);
    }
    const reply = route.replies.length > 1 ? route.replies.shift() : route.replies[0];
    if (reply && 'status' in reply && typeof reply.status === 'number' && reply.status >= 400) {
      throw new HttpError(request.body, { status: reply.status, responseBody: reply.body });
    }
    return { status: 200, headers: {}, body: reply?.body };
  });
  return seen;
}

function run(action: RunnableAction, propsValue: Record<string, unknown>) {
  return action.run({ auth: { props: auth }, propsValue });
}

beforeEach(() => {
  vi.spyOn(testmuaiApi, 'sleep').mockResolvedValue(undefined);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('auth', () => {
  test('valid credentials', async () => {
    const seen = mockHttp([{ method: HttpMethod.GET, match: /automation\/api\/v1\/builds/, replies: [{ body: { data: [] } }] }]);
    const result = await testmuaiAuth.validate?.({ auth, server: { apiUrl: '', publicUrl: '' } });
    expect(result).toEqual({ valid: true });
    expect(seen[0].headers?.['Authorization']).toBe(expectedAuthHeader);
  });
  test('rejected credentials', async () => {
    mockHttp([{ method: HttpMethod.GET, match: /builds/, replies: [{ status: 401, body: 'denied' }] }]);
    const result = await testmuaiAuth.validate?.({ auth, server: { apiUrl: '', publicUrl: '' } });
    expect(result).toEqual({ valid: false, error: 'Invalid username or access key.' });
  });
});

describe('run_kaneai_test_run', () => {
  test('sends the documented body and returns job links without waiting', async () => {
    const seen = mockHttp([
      {
        method: HttpMethod.POST,
        match: /test-manager-api\.lambdatest\.com\/api\/atm\/v1\/hyperexecute$/,
        replies: [{ body: { job_id: 'J1', app_job_id: '', test_run_id: 'TR', job_link: 'https://he/J1' } }],
      },
    ]);
    const output = await run(runKaneaiTestRun, {
      testRunId: ' TR ',
      title: 'nightly',
      concurrency: 3,
      region: 'eastus',
      tunnelName: 'my-tunnel',
      environmentId: 0,
      retryOnFailure: false,
      maxRetries: 2,
      reportEmails: ['a@example.com', ''],
      additionalSettings: { accessibility: true, test_run_id: 'ignored' },
      waitForCompletion: false,
    });
    expect(seen[0].body).toEqual({
      accessibility: true,
      test_run_id: 'TR',
      concurrency: 3,
      retry_on_failure: false,
      max_retries: 2,
      title: 'nightly',
      region: 'eastus',
      tunnel: 'my-tunnel',
      environment_id: 0,
      report_enabled: true,
      report_email_to: ['a@example.com'],
    });
    expect(output).toMatchObject({ jobId: 'J1', appJobId: null, jobLink: 'https://he/J1', finished: false });
  });

  test('waits for web and mobile jobs', async () => {
    mockHttp([
      { method: HttpMethod.POST, match: /hyperexecute$/, replies: [{ body: { job_id: 'W', app_job_id: 'M' } }] },
      { method: HttpMethod.GET, match: /v2\.0\/job\/W$/, replies: [{ body: { data: { status: 'running' } } }, { body: { data: { status: 'completed' } } }] },
      { method: HttpMethod.GET, match: /v2\.0\/job\/M$/, replies: [{ body: { data: { status: 'Completed' } } }] },
    ]);
    const output = await run(runKaneaiTestRun, { testRunId: 'TR', waitForCompletion: true, timeoutSeconds: 60 });
    expect(output).toMatchObject({ finished: true, timedOut: false, succeeded: true });
    expect(output.jobs).toHaveLength(2);
  });

  test('reports a failed job', async () => {
    mockHttp([
      { method: HttpMethod.POST, match: /hyperexecute$/, replies: [{ body: { job_id: 'W' } }] },
      { method: HttpMethod.GET, match: /job\/W$/, replies: [{ body: { data: { status: 'Timed Out' } } }] },
    ]);
    const output = await run(runKaneaiTestRun, { testRunId: 'TR', waitForCompletion: true, timeoutSeconds: 60 });
    expect(output).toMatchObject({ finished: true, succeeded: false });
  });

  test('stops waiting at the timeout', async () => {
    mockHttp([
      { method: HttpMethod.POST, match: /hyperexecute$/, replies: [{ body: { job_id: 'W' } }] },
      { method: HttpMethod.GET, match: /job\/W$/, replies: [{ body: { data: { status: 'running' } } }] },
    ]);
    const output = await run(runKaneaiTestRun, { testRunId: 'TR', waitForCompletion: true, timeoutSeconds: 0 });
    expect(output).toMatchObject({ finished: false, timedOut: true, succeeded: false });
  });

  test('validates limits and a missing job id', async () => {
    await expect(run(runKaneaiTestRun, { testRunId: 'TR', maxRetries: 6 })).rejects.toThrow(/between 0 and 5/);
    await expect(
      run(runKaneaiTestRun, { testRunId: 'TR', reportEmails: Array.from({ length: 11 }, (_, i) => `u${i}@x.com`) })
    ).rejects.toThrow(/at most 10/);
    mockHttp([{ method: HttpMethod.POST, match: /hyperexecute$/, replies: [{ body: { message: 'bad run' } }] }]);
    await expect(run(runKaneaiTestRun, { testRunId: 'TR' })).rejects.toThrow(/did not return a job ID/);
  });

  test('turns an API error into a readable message', async () => {
    mockHttp([{ method: HttpMethod.POST, match: /hyperexecute$/, replies: [{ status: 400, body: { message: 'test run not found' } }] }]);
    await expect(run(runKaneaiTestRun, { testRunId: 'TR' })).rejects.toThrow('Trigger KaneAI test run failed with HTTP 400: test run not found');
  });
});

describe('get_hyperexecute_job_status', () => {
  test('returns the job state', async () => {
    mockHttp([{ method: HttpMethod.GET, match: /api\.hyperexecute\.cloud\/v2\.0\/job\/J1$/, replies: [{ body: { data: { status: 'completed', id: 'J1' } } }] }]);
    const output = await run(getHyperexecuteJobStatus, { jobId: 'J1' });
    expect(output).toMatchObject({ jobId: 'J1', status: 'completed', finished: true, succeeded: true });
  });
  test('classifies statuses', () => {
    expect(hyperexecute.classify('Completed')).toBe('completed');
    expect(hyperexecute.classify('Partially Completed')).toBe('failed');
    expect(hyperexecute.classify('Lambda Error')).toBe('failed');
    expect(hyperexecute.classify('cancelled')).toBe('failed');
    expect(hyperexecute.classify('initiated')).toBe('running');
  });
});

describe('run_agent_testing_suite', () => {
  const projects = { method: HttpMethod.GET, match: /api\/projects\/list$/, replies: [{ body: { data: { projects: [
    { project_id: 'PH', name: 'Phone', agent_type: 'phone_caller_outbound' },
    { project_id: 'CH', name: 'Chat', agent_type: 'Chat Agent' },
    { project_id: 'XX', name: 'Other', agent_type: 'image_analyzer' },
  ] } } }] };

  test('phone suite: starts calls with the suite scenarios and waits for the verdict', async () => {
    const seen = mockHttp([
      projects,
      { method: HttpMethod.GET, match: /api\/suites\/PH\/overview$/, replies: [{ body: { suites: [
        { suite_id: 'S1', suite_name: 'Smoke', scenario_ids: [{ scenario_id: 'A', prompt: 'x' }, 'B'] },
      ] } }] },
      { method: HttpMethod.POST, match: /api\/initiatecall$/, replies: [{ body: { data: { suite_run_id: 'R1' } } }] },
      { method: HttpMethod.GET, match: /api\/suites\/S1\/summary$/, replies: [
        { body: { data: { status: 'running' } } },
        { body: { data: { status: 'completed', overall_stats: { failed_calls: 0, needs_improvement_calls: 0 } } } },
      ] },
    ]);
    const output = await run(runAgentTestingSuite, { project: 'PH', suite: 'S1', waitForCompletion: true, timeoutSeconds: 60 });
    const start = seen.find((r) => r.url.endsWith('/api/initiatecall'));
    expect(start?.body).toEqual({
      project_id: 'PH',
      suite_id: 'S1',
      suite_name: 'Smoke',
      languages: ['en', 'hi'],
      scenario_ids: ['A', 'B'],
      scenarios: [{ scenario_id: 'A', prompt: 'x' }],
    });
    expect(output).toMatchObject({ type: 'phone', runId: 'R1', status: 'completed', finished: true, passed: true });
    expect(output.resultsUrl).toBe('https://agent-to-agent.lambdatest.com/agent-ui/agent/PH/results?suiteId=S1&suiteName=Smoke');
  });

  test('phone suite with failed calls does not pass', async () => {
    mockHttp([
      projects,
      { method: HttpMethod.GET, match: /suites\/PH\/overview$/, replies: [{ body: { suites: [{ id: 'S1', name: 'Smoke' }] } }] },
      { method: HttpMethod.POST, match: /initiatecall$/, replies: [{ body: { run_id: 'R1' } }] },
      { method: HttpMethod.GET, match: /suites\/S1\/summary$/, replies: [{ body: { data: { status: 'completed', overall_stats: { failed_calls: 2 } } } }] },
    ]);
    const output = await run(runAgentTestingSuite, { project: 'PH', suite: 'S1', waitForCompletion: true });
    expect(output).toMatchObject({ finished: true, passed: false });
  });

  test('chat suite: uses the default endpoint profile and returns the job', async () => {
    const seen = mockHttp([
      projects,
      { method: HttpMethod.GET, match: /suites\/CH\/overview$/, replies: [{ body: { suites: [{ id: 'S2', name: 'FAQ', endpoint_profile_id: 'SUITEP' }] } }] },
      { method: HttpMethod.GET, match: /projects\/CH\/endpoint-profiles$/, replies: [{ body: { endpoint_profiles: [{ id: 'P1' }, { id: 'P2', is_default: true }] } }] },
      { method: HttpMethod.POST, match: /run-evaluation-hyperexecute$/, replies: [{ body: { data: { job_id: 'HJ', hyperexecute_url: 'https://he/HJ' } } }] },
    ]);
    const output = await run(runAgentTestingSuite, { project: 'CH', suite: 'S2', workflow: 'WF' });
    const start = seen.find((r) => r.url.endsWith('/run-evaluation-hyperexecute'));
    expect(start?.body).toEqual({ project_id: 'CH', workflow_id: 'WF', suite_id: 'S2', endpoint_profile_id: 'P2' });
    expect(output).toMatchObject({ type: 'chat', jobId: 'HJ', hyperexecuteUrl: 'https://he/HJ', status: 'running' });
    expect(output.resultsUrl).toBe('https://agent-to-agent.lambdatest.com/agent-ui/agent/CH/workflow/WF/suite/S2/results');
  });

  test('chat suite falls back to the suite endpoint profile', async () => {
    const seen = mockHttp([
      projects,
      { method: HttpMethod.GET, match: /suites\/CH\/overview$/, replies: [{ body: { suites: [{ id: 'S2', name: 'FAQ', endpoint_profile_id: 'SUITEP' }] } }] },
      { method: HttpMethod.GET, match: /endpoint-profiles$/, replies: [{ body: { endpoint_profiles: [] } }] },
      { method: HttpMethod.POST, match: /run-evaluation-hyperexecute$/, replies: [{ body: { job_id: 'HJ' } }] },
    ]);
    await run(runAgentTestingSuite, { project: 'CH', suite: 'S2', workflow: 'WF' });
    expect(seen.find((r) => r.url.endsWith('/run-evaluation-hyperexecute'))?.body).toMatchObject({ endpoint_profile_id: 'SUITEP' });
  });

  test('errors', async () => {
    mockHttp([
      projects,
      { method: HttpMethod.GET, match: /suites\/CH\/overview$/, replies: [{ body: { suites: [{ id: 'S2', name: 'FAQ' }] } }] },
    ]);
    await expect(run(runAgentTestingSuite, { project: 'CH', suite: 'S2' })).rejects.toThrow(/need a Workflow/);
    await expect(run(runAgentTestingSuite, { project: 'CH', suite: 'NOPE', workflow: 'WF' })).rejects.toThrow(/Suite NOPE was not found/);
    await expect(run(runAgentTestingSuite, { project: 'XX', suite: 'S' })).rejects.toThrow(/not supported/);
    await expect(run(runAgentTestingSuite, { project: 'ZZ', suite: 'S' })).rejects.toThrow(/project ZZ was not found/);
  });
});

describe('get_agent_testing_suite_results', () => {
  test('returns summary and calls', async () => {
    mockHttp([
      { method: HttpMethod.GET, match: /suites\/S1\/summary$/, replies: [{ body: { data: { status: 'completed', overall_stats: { total_calls: 3 } } } }] },
      { method: HttpMethod.GET, match: /suites\/S1\/call-results-overview$/, replies: [{ body: { data: { call_results: [{ call_id: 'C1' }] } } }] },
    ]);
    const output = await run(getAgentTestingSuiteResults, { project: 'PH', suite: 'S1', includeCalls: true });
    expect(output).toMatchObject({ suiteId: 'S1', status: 'completed', overallStats: { total_calls: 3 }, calls: [{ call_id: 'C1' }] });
  });
});

type Route = {
  method: HttpMethod;
  match: RegExp;
  replies: { status?: number; body: unknown }[];
};

type RunnableAction = {
  run: (ctx: never) => Promise<unknown>;
};
