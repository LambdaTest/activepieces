import { createAction, Property } from '@activepieces/pieces-framework';
import { testmuaiAuth } from '../../common/auth';
import { testmuaiApi } from '../../common/api';
import { DEFAULT_WAIT_SECONDS } from '../../common/constants';
import { hyperexecute } from '../../common/hyperexecute';

export const runKaneaiTestRun = createAction({
  auth: testmuaiAuth,
  name: 'run_kaneai_test_run',
  displayName: 'Run KaneAI Test Run',
  description:
    'Run a saved KaneAI test run on HyperExecute, optionally waiting for the result.',
  audience: 'both',
  aiMetadata: {
    description:
      'Starts a saved KaneAI test run (from TestMu AI Test Manager) on HyperExecute cloud browsers or devices and returns the HyperExecute job IDs and links. With "Wait for Completion" on, it polls until the jobs finish and reports whether they completed. Not idempotent: each call starts a new run that uses test minutes.',
    idempotent: false,
  },
  props: {
    testRunId: Property.ShortText({
      displayName: 'Test Run ID',
      description:
        'In Test Manager, open your project → Test Runs → the test run, and copy the ID from the page URL. The run must contain KaneAI-generated test cases.',
      required: true,
    }),
    title: Property.ShortText({
      displayName: 'Build Name',
      description: 'Name shown for this run on HyperExecute. Generated if empty.',
      required: false,
    }),
    concurrency: Property.Number({
      displayName: 'Concurrency',
      description: 'Number of tests to run in parallel.',
      required: false,
      defaultValue: 1,
    }),
    region: Property.StaticDropdown({
      displayName: 'Region (web tests)',
      required: false,
      options: {
        options: [
          { label: 'US East', value: 'eastus' },
          { label: 'Central India', value: 'centralindia' },
        ],
      },
    }),
    tunnelName: Property.ShortText({
      displayName: 'Tunnel Name',
      description:
        'Name of a running TestMu AI Tunnel, to test apps on a private network.',
      required: false,
    }),
    environmentId: Property.Number({
      displayName: 'Environment ID',
      description: 'Numeric ID of a Test Manager environment to run against.',
      required: false,
    }),
    retryOnFailure: Property.Checkbox({
      displayName: 'Retry on Failure',
      required: false,
      defaultValue: true,
    }),
    maxRetries: Property.Number({
      displayName: 'Max Retries',
      description: 'Up to 5.',
      required: false,
      defaultValue: 1,
    }),
    reportEmails: Property.Array({
      displayName: 'Email Report To',
      description:
        'Up to 10 addresses that get the HTML report when the run ends. Turns on the report.',
      required: false,
    }),
    additionalSettings: Property.Json({
      displayName: 'Additional Settings',
      description:
        'Other run settings as JSON, for example {"accessibility": true, "network_logs": true, "mobile_region": "eu"}. See the KaneAI HyperExecute API docs for all fields.',
      required: false,
    }),
    waitForCompletion: Property.Checkbox({
      displayName: 'Wait for Completion',
      description:
        'Poll the HyperExecute jobs until they finish. Steps are stopped after your instance flow timeout (600 s by default), so for longer runs leave this off and use Get HyperExecute Job Status later.',
      required: false,
      defaultValue: false,
    }),
    timeoutSeconds: Property.Number({
      displayName: 'Max Wait (seconds)',
      required: false,
      defaultValue: DEFAULT_WAIT_SECONDS,
    }),
  },
  async run(context) {
    const auth = context.auth.props;
    const p = context.propsValue;
    const maxRetries = p.maxRetries ?? 1;
    if (maxRetries < 0 || maxRetries > 5) {
      throw new Error('Max Retries must be between 0 and 5.');
    }
    const emails = (p.reportEmails ?? [])
      .map((email) => testmuaiApi.asString(email).trim())
      .filter((email) => email !== '');
    if (emails.length > 10) {
      throw new Error('Email Report To accepts at most 10 addresses.');
    }
    const extra = testmuaiApi.isRecord(p.additionalSettings)
      ? p.additionalSettings
      : {};

    const body: Record<string, unknown> = {
      ...extra,
      test_run_id: p.testRunId.trim(),
      concurrency: p.concurrency ?? 1,
      retry_on_failure: p.retryOnFailure ?? true,
      max_retries: maxRetries,
      ...(p.title ? { title: p.title } : {}),
      ...(p.region ? { region: p.region } : {}),
      ...(p.tunnelName ? { tunnel: p.tunnelName } : {}),
      ...(p.environmentId !== undefined && p.environmentId !== null
        ? { environment_id: p.environmentId }
        : {}),
      ...(emails.length > 0
        ? { report_enabled: true, report_email_to: emails }
        : {}),
    };

    const started = await testmuaiApi.triggerKaneaiTestRun({ auth, body });
    const jobId = testmuaiApi.asString(started['job_id']);
    const appJobId = testmuaiApi.asString(started['app_job_id']);
    const jobIds = [jobId, appJobId].filter(
      (id, index, all) => id !== '' && all.indexOf(id) === index
    );
    if (jobIds.length === 0) {
      throw new Error(
        `TestMu AI did not return a job ID for test run ${p.testRunId}. Response: ${JSON.stringify(started).slice(0, 300)}`
      );
    }

    const result = {
      testRunId: p.testRunId,
      jobId: jobId || null,
      appJobId: appJobId || null,
      jobLink: testmuaiApi.asString(started['job_link']) || null,
      mobileJobLink: testmuaiApi.asString(started['mobile_job_link']) || null,
    };
    if (!p.waitForCompletion) {
      return { ...result, finished: false };
    }

    const { jobs, timedOut } = await hyperexecute.waitForJobs({
      auth,
      jobIds,
      timeoutSeconds: p.timeoutSeconds ?? DEFAULT_WAIT_SECONDS,
    });
    return {
      ...result,
      finished: !timedOut,
      timedOut,
      succeeded: !timedOut && jobs.every((job) => job.succeeded),
      jobs: jobs.map(({ jobId: id, jobLink, status, finished, succeeded }) => ({
        jobId: id,
        jobLink,
        status,
        finished,
        succeeded,
      })),
    };
  },
});
