import { createAction, Property } from '@activepieces/pieces-framework';
import { testmuaiAuth } from '../../common/auth';
import { testmuaiApi, TestMuCredentials } from '../../common/api';
import {
  AGENT_TESTING_POLL_MS,
  DEFAULT_WAIT_SECONDS,
} from '../../common/constants';
import { testmuaiProps } from '../../common/props';

export const runAgentTestingSuite = createAction({
  auth: testmuaiAuth,
  name: 'run_agent_testing_suite',
  displayName: 'Run Agent Testing Suite',
  description:
    'Run a saved Agent Testing suite against your AI agent (chat, voice, phone or IVR).',
  audience: 'both',
  aiMetadata: {
    description:
      'Starts a saved TestMu AI Agent Testing suite. Chat projects run an evaluation on HyperExecute and need a workflow; phone, voice and IVR projects place REAL phone calls. Returns run identifiers and a results URL; for phone suites it can wait for the final verdict. Not idempotent: every call starts a new run.',
    idempotent: false,
  },
  props: {
    project: testmuaiProps.agentTestingProject(),
    suite: testmuaiProps.agentTestingSuite(),
    workflow: testmuaiProps.agentTestingWorkflow(),
    endpointProfile: testmuaiProps.agentTestingEndpointProfile(),
    phoneCallNote: Property.MarkDown({
      value:
        'Phone, voice and IVR suites place **real phone calls** to your agent each time this step runs.',
    }),
    waitForCompletion: Property.Checkbox({
      displayName: 'Wait for Completion (phone suites)',
      description:
        'Poll the suite until it finishes and return the verdict. Chat evaluations run asynchronously; use Get Agent Testing Suite Results later.',
      required: false,
      defaultValue: false,
    }),
    timeoutSeconds: Property.Number({
      displayName: 'Max Wait (seconds)',
      description:
        'Steps are stopped after your instance flow timeout (600 s by default).',
      required: false,
      defaultValue: DEFAULT_WAIT_SECONDS,
    }),
  },
  async run(context) {
    const auth = context.auth.props;
    const { project: projectId, suite: suiteId } = context.propsValue;

    const projects = await testmuaiApi.listAgentTestingProjects({ auth });
    const project = projects.find((item) => item.projectId === projectId);
    if (!project) {
      throw new Error(`Agent Testing project ${projectId} was not found.`);
    }
    const executionType = testmuaiApi.agentTestingExecutionType(
      project.agentType
    );
    if (executionType === null) {
      throw new Error(
        `Project type "${project.agentType}" is not supported by this action yet.`
      );
    }

    const suites = await testmuaiApi.listAgentTestingSuites({ auth, projectId });
    const suite = suites.find((item) => item.id === suiteId);
    if (!suite) {
      throw new Error(`Suite ${suiteId} was not found in project ${projectId}.`);
    }

    if (executionType === 'chat') {
      return runChat({
        auth,
        projectId,
        suiteId: suite.id,
        suiteName: suite.name,
        suiteEndpointProfileId: suite.endpointProfileId,
        workflowId: context.propsValue.workflow ?? '',
        endpointProfileId: context.propsValue.endpointProfile ?? '',
      });
    }

    const body: Record<string, unknown> = {
      project_id: projectId,
      suite_id: suite.id,
      suite_name: suite.name || suite.id,
      languages: ['en', 'hi'],
      scenario_ids: suite.scenarioIds,
      ...(suite.scenarioPayloads.length > 0
        ? { scenarios: suite.scenarioPayloads }
        : {}),
    };
    const runId = await testmuaiApi.startAgentTestingSuite({ auth, body });
    if (runId === '') {
      throw new Error('TestMu AI did not return a run ID for the suite.');
    }
    const started = {
      type: 'phone',
      projectId,
      suiteId: suite.id,
      suiteName: suite.name,
      runId,
      resultsUrl: testmuaiApi.phoneResultsUrl({
        projectId,
        suiteId: suite.id,
        suiteName: suite.name,
      }),
    };
    if (!context.propsValue.waitForCompletion) {
      return { ...started, status: 'pending', finished: false };
    }
    const outcome = await waitForSuite({
      auth,
      suiteId: suite.id,
      timeoutSeconds: context.propsValue.timeoutSeconds ?? DEFAULT_WAIT_SECONDS,
    });
    return { ...started, ...outcome };
  },
});

async function runChat({
  auth,
  projectId,
  suiteId,
  suiteName,
  suiteEndpointProfileId,
  workflowId,
  endpointProfileId,
}: {
  auth: TestMuCredentials;
  projectId: string;
  suiteId: string;
  suiteName: string;
  suiteEndpointProfileId: string;
  workflowId: string;
  endpointProfileId: string;
}) {
  if (workflowId === '') {
    throw new Error('Chat agent projects need a Workflow.');
  }
  const chosenProfile =
    endpointProfileId ||
    (await defaultEndpointProfile({ auth, projectId })) ||
    suiteEndpointProfileId;
  if (chosenProfile === '') {
    throw new Error(
      'This chat project has no endpoint profile. Create one in Agent Testing, then select it here.'
    );
  }
  const started = await testmuaiApi.startAgentTestingChatEvaluation({
    auth,
    body: {
      project_id: projectId,
      workflow_id: workflowId,
      suite_id: suiteId,
      endpoint_profile_id: chosenProfile,
    },
  });
  const jobId = testmuaiApi.asString(started['job_id']);
  if (jobId === '') {
    throw new Error('TestMu AI did not return a job ID for the chat evaluation.');
  }
  return {
    type: 'chat',
    projectId,
    suiteId,
    suiteName,
    workflowId,
    jobId,
    hyperexecuteUrl: testmuaiApi.asString(started['hyperexecute_url']) || null,
    status: 'running',
    finished: false,
    resultsUrl: testmuaiApi.chatResultsUrl({ projectId, workflowId, suiteId }),
  };
}

async function defaultEndpointProfile({
  auth,
  projectId,
}: {
  auth: TestMuCredentials;
  projectId: string;
}): Promise<string> {
  const profiles = await testmuaiApi.listAgentTestingEndpointProfiles({
    auth,
    projectId,
  });
  const chosen = profiles.find((profile) => profile.isDefault) ?? profiles[0];
  return chosen?.id ?? '';
}

async function waitForSuite({
  auth,
  suiteId,
  timeoutSeconds,
}: {
  auth: TestMuCredentials;
  suiteId: string;
  timeoutSeconds: number;
}) {
  const deadline = Date.now() + timeoutSeconds * 1000;
  for (;;) {
    const summary = await testmuaiApi.getAgentTestingSuiteSummary({
      auth,
      suiteId,
    });
    const status = testmuaiApi.asString(summary['status']).trim().toLowerCase();
    if (TERMINAL_STATES.includes(status)) {
      return {
        status,
        finished: true,
        timedOut: false,
        passed: suitePassed({ status, summary }),
        summary,
      };
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      return {
        status: status || 'running',
        finished: false,
        timedOut: true,
        passed: false,
        summary,
      };
    }
    await testmuaiApi.sleep(Math.min(AGENT_TESTING_POLL_MS, remaining));
  }
}

function suitePassed({
  status,
  summary,
}: {
  status: string;
  summary: Record<string, unknown>;
}): boolean {
  if (status !== 'completed') {
    return false;
  }
  const stats = summary['overall_stats'];
  if (!testmuaiApi.isRecord(stats)) {
    return true;
  }
  return FAILING_COUNTS.every((key) => Number(stats[key] ?? 0) === 0);
}

const TERMINAL_STATES = ['completed', 'failed', 'cancelled', 'timeout'];
const FAILING_COUNTS = ['failed_calls', 'needs_improvement_calls', 'skipped_calls'];
