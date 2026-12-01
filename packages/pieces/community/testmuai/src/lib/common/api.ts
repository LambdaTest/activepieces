import {
  HttpError,
  HttpMethod,
  QueryParams,
  httpClient,
} from '@activepieces/pieces-common';
import { basicAuthHeader } from './auth';
import {
  AGENT_TESTING_API_URL,
  AGENT_TESTING_UI_URL,
  HYPEREXECUTE_API_URL,
  TEST_MANAGER_API_URL,
} from './constants';

async function triggerKaneaiTestRun({
  auth,
  body,
}: {
  auth: TestMuCredentials;
  body: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  const response = await send({
    auth,
    method: HttpMethod.POST,
    url: `${TEST_MANAGER_API_URL}/api/atm/v1/hyperexecute`,
    body,
    action: 'Trigger KaneAI test run',
  });
  return isRecord(response) ? response : {};
}

async function getHyperexecuteJob({
  auth,
  jobId,
}: {
  auth: TestMuCredentials;
  jobId: string;
}): Promise<Record<string, unknown>> {
  const response = await send({
    auth,
    method: HttpMethod.GET,
    url: `${HYPEREXECUTE_API_URL}/v2.0/job/${encodeURIComponent(jobId)}`,
    action: 'Get HyperExecute job',
  });
  return findMapping({ value: response, key: 'data' });
}

async function listAgentTestingProjects({
  auth,
}: {
  auth: TestMuCredentials;
}): Promise<AgentTestingProject[]> {
  const response = await send({
    auth,
    method: HttpMethod.GET,
    url: `${AGENT_TESTING_API_URL}/api/projects/list`,
    action: 'List Agent Testing projects',
  });
  return findList({ value: response, preferred: 'projects' })
    .filter(isRecord)
    .map((item) => ({
      projectId: asString(item['project_id']),
      name: asString(item['name']),
      agentType: asString(item['agent_type']),
    }))
    .filter((project) => project.projectId !== '');
}

async function listAgentTestingSuites({
  auth,
  projectId,
}: {
  auth: TestMuCredentials;
  projectId: string;
}): Promise<AgentTestingSuite[]> {
  const response = await send({
    auth,
    method: HttpMethod.GET,
    url: `${AGENT_TESTING_API_URL}/api/suites/${encodeURIComponent(projectId)}/overview`,
    action: 'List Agent Testing suites',
  });
  return findList({ value: response, preferred: 'suites' })
    .filter(isRecord)
    .map(toSuite)
    .filter((suite) => suite.id !== '');
}

async function listAgentTestingWorkflows({
  auth,
  projectId,
}: {
  auth: TestMuCredentials;
  projectId: string;
}): Promise<NamedItem[]> {
  const response = await send({
    auth,
    method: HttpMethod.GET,
    url: `${AGENT_TESTING_API_URL}/api/projects/${encodeURIComponent(projectId)}/workflows`,
    action: 'List Agent Testing workflows',
  });
  return findList({ value: response, preferred: 'workflows' })
    .filter(isRecord)
    .map((item) => ({
      id: asString(item['workflow_id']) || asString(item['id']),
      name: asString(item['name']),
    }))
    .filter((workflow) => workflow.id !== '');
}

async function listAgentTestingEndpointProfiles({
  auth,
  projectId,
}: {
  auth: TestMuCredentials;
  projectId: string;
}): Promise<EndpointProfile[]> {
  const response = await send({
    auth,
    method: HttpMethod.GET,
    url: `${AGENT_TESTING_API_URL}/api/projects/${encodeURIComponent(projectId)}/endpoint-profiles`,
    action: 'List Agent Testing endpoint profiles',
  });
  return findList({ value: response, preferred: 'endpoint_profiles' })
    .filter(isRecord)
    .map((item) => ({
      id: asString(item['id']),
      name: asString(item['name']),
      isDefault: item['is_default'] === true,
    }))
    .filter((profile) => profile.id !== '');
}

async function startAgentTestingChatEvaluation({
  auth,
  body,
}: {
  auth: TestMuCredentials;
  body: Record<string, unknown>;
}): Promise<Record<string, unknown>> {
  const response = await send({
    auth,
    method: HttpMethod.POST,
    url: `${AGENT_TESTING_API_URL}/api/run-evaluation-hyperexecute`,
    body,
    action: 'Start Agent Testing chat evaluation',
  });
  return findMapping({ value: response, key: 'data' });
}

async function startAgentTestingSuite({
  auth,
  body,
}: {
  auth: TestMuCredentials;
  body: Record<string, unknown>;
}): Promise<string> {
  const response = await send({
    auth,
    method: HttpMethod.POST,
    url: `${AGENT_TESTING_API_URL}/api/initiatecall`,
    body,
    action: 'Start Agent Testing suite',
  });
  return findRunId(response);
}

async function getAgentTestingSuiteSummary({
  auth,
  suiteId,
}: {
  auth: TestMuCredentials;
  suiteId: string;
}): Promise<Record<string, unknown>> {
  const response = await send({
    auth,
    method: HttpMethod.GET,
    url: `${AGENT_TESTING_API_URL}/api/suites/${encodeURIComponent(suiteId)}/summary`,
    action: 'Get Agent Testing suite summary',
  });
  return findMapping({ value: response, key: 'data' });
}

async function getAgentTestingSuiteCalls({
  auth,
  suiteId,
}: {
  auth: TestMuCredentials;
  suiteId: string;
}): Promise<Record<string, unknown>[]> {
  const response = await send({
    auth,
    method: HttpMethod.GET,
    url: `${AGENT_TESTING_API_URL}/api/suites/${encodeURIComponent(suiteId)}/call-results-overview`,
    action: 'Get Agent Testing suite calls',
  });
  return findList({ value: response, preferred: 'call_results' }).filter(
    isRecord
  );
}

function agentTestingExecutionType(agentType: string): 'chat' | 'phone' | null {
  const value = agentType.trim().toLowerCase().replace(/[_ ]/g, '-');
  if (CHAT_AGENT_TYPES.includes(value)) {
    return 'chat';
  }
  if (PHONE_AGENT_TYPES.includes(value)) {
    return 'phone';
  }
  return null;
}

function phoneResultsUrl({
  projectId,
  suiteId,
  suiteName,
}: {
  projectId: string;
  suiteId: string;
  suiteName: string;
}): string {
  return `${AGENT_TESTING_UI_URL}/${encodeURIComponent(projectId)}/results?suiteId=${encodeURIComponent(suiteId)}&suiteName=${encodeURIComponent(suiteName)}`;
}

function chatResultsUrl({
  projectId,
  workflowId,
  suiteId,
}: {
  projectId: string;
  workflowId: string;
  suiteId: string;
}): string {
  return `${AGENT_TESTING_UI_URL}/${encodeURIComponent(projectId)}/workflow/${encodeURIComponent(workflowId)}/suite/${encodeURIComponent(suiteId)}/results`;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function send({
  auth,
  method,
  url,
  body,
  queryParams,
  action,
}: {
  auth: TestMuCredentials;
  method: HttpMethod;
  url: string;
  body?: Record<string, unknown>;
  queryParams?: QueryParams;
  action: string;
}): Promise<unknown> {
  try {
    const response = await httpClient.sendRequest<unknown>({
      method,
      url,
      body,
      queryParams,
      headers: {
        Authorization: basicAuthHeader(auth.username, auth.accessKey),
        Accept: 'application/json',
      },
    });
    return response.body;
  } catch (e) {
    if (e instanceof HttpError) {
      throw new Error(describeHttpError({ action, error: e }));
    }
    throw e;
  }
}

function describeHttpError({
  action,
  error,
}: {
  action: string;
  error: HttpError;
}): string {
  const { status, body } = error.response;
  if (status === 401) {
    return `${action} failed: invalid username or access key (HTTP 401).`;
  }
  if (status === 403) {
    return `${action} failed: this account has no access to the product (HTTP 403).`;
  }
  const detail = errorDetail(body);
  return `${action} failed with HTTP ${status}${detail ? `: ${detail}` : '.'}`;
}

function errorDetail(body: unknown): string {
  if (typeof body === 'string') {
    return body.slice(0, 300);
  }
  if (isRecord(body)) {
    for (const key of ['message', 'error', 'detail', 'msg']) {
      const value = body[key];
      if (typeof value === 'string' && value.trim() !== '') {
        return value.slice(0, 300);
      }
    }
  }
  return '';
}

function toSuite(item: Record<string, unknown>): AgentTestingSuite {
  const rawScenarios = Array.isArray(item['scenario_ids'])
    ? item['scenario_ids']
    : [];
  const scenarioIds = rawScenarios
    .map((scenario) =>
      isRecord(scenario) ? asString(scenario['scenario_id']) : asString(scenario)
    )
    .filter((id) => id !== '');
  return {
    id: asString(item['id']) || asString(item['suite_id']),
    name: asString(item['name']) || asString(item['suite_name']),
    projectId: asString(item['project_id']),
    workflowId: asString(item['workflow_id']),
    endpointProfileId: asString(item['endpoint_profile_id']),
    scenarioIds,
    scenarioPayloads: rawScenarios.filter(isRecord),
    latestStatus: asString(item['latest_status']),
  };
}

function findList({
  value,
  preferred,
}: {
  value: unknown;
  preferred: string;
}): unknown[] {
  if (Array.isArray(value)) {
    return value;
  }
  if (!isRecord(value)) {
    return [];
  }
  for (const key of [preferred, 'data', 'items', 'results']) {
    const child = value[key];
    if (Array.isArray(child)) {
      return child;
    }
    if (isRecord(child)) {
      const found = findList({ value: child, preferred });
      if (found.length > 0) {
        return found;
      }
    }
  }
  return [];
}

function findMapping({
  value,
  key,
}: {
  value: unknown;
  key: string;
}): Record<string, unknown> {
  if (!isRecord(value)) {
    return {};
  }
  const child = value[key];
  return isRecord(child) ? child : value;
}

function findRunId(value: unknown): string {
  if (!isRecord(value)) {
    return '';
  }
  for (const key of ['suite_run_id', 'run_id', 'id']) {
    const candidate = value[key];
    if (typeof candidate === 'string' && candidate.trim() !== '') {
      return candidate;
    }
  }
  return findRunId(value['data']);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function asString(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number') {
    return String(value);
  }
  return '';
}

const CHAT_AGENT_TYPES = ['chat', 'chat-agent', 'chatbot'];
const PHONE_AGENT_TYPES = [
  'phone',
  'voice',
  'phone-caller',
  'phone-caller-inbound',
  'phone-caller-inbound-agent',
  'phone-caller-outbound',
  'phone-caller-outbound-agent',
  'phone-agent',
  'ivr',
  'ivr-agent',
];

export const testmuaiApi = {
  triggerKaneaiTestRun,
  getHyperexecuteJob,
  listAgentTestingProjects,
  listAgentTestingSuites,
  listAgentTestingWorkflows,
  listAgentTestingEndpointProfiles,
  startAgentTestingChatEvaluation,
  startAgentTestingSuite,
  getAgentTestingSuiteSummary,
  getAgentTestingSuiteCalls,
  agentTestingExecutionType,
  phoneResultsUrl,
  chatResultsUrl,
  asString,
  isRecord,
  sleep,
};

export type TestMuCredentials = {
  username: string;
  accessKey: string;
};

export type AgentTestingProject = {
  projectId: string;
  name: string;
  agentType: string;
};

export type AgentTestingSuite = {
  id: string;
  name: string;
  projectId: string;
  workflowId: string;
  endpointProfileId: string;
  scenarioIds: string[];
  scenarioPayloads: Record<string, unknown>[];
  latestStatus: string;
};

export type NamedItem = {
  id: string;
  name: string;
};

export type EndpointProfile = NamedItem & {
  isDefault: boolean;
};
