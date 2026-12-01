import { testmuaiApi, TestMuCredentials } from './api';
import { HYPEREXECUTE_JOB_URL, HYPEREXECUTE_POLL_MS } from './constants';

function classify(status: string): JobOutcome {
  const s = status.trim().toLowerCase();
  if (s === 'completed') {
    return 'completed';
  }
  if (FAILED_PATTERNS.some((pattern) => pattern.test(s))) {
    return 'failed';
  }
  return 'running';
}

async function getJob({
  auth,
  jobId,
}: {
  auth: TestMuCredentials;
  jobId: string;
}): Promise<JobState> {
  const data = await testmuaiApi.getHyperexecuteJob({ auth, jobId });
  const status = testmuaiApi.asString(data['status']);
  const outcome = classify(status);
  return {
    jobId,
    jobLink: `${HYPEREXECUTE_JOB_URL}${encodeURIComponent(jobId)}`,
    status,
    finished: outcome !== 'running',
    succeeded: outcome === 'completed',
    data,
  };
}

async function waitForJobs({
  auth,
  jobIds,
  timeoutSeconds,
}: {
  auth: TestMuCredentials;
  jobIds: string[];
  timeoutSeconds: number;
}): Promise<{ jobs: JobState[]; timedOut: boolean }> {
  const deadline = Date.now() + timeoutSeconds * 1000;
  for (;;) {
    const jobs = await Promise.all(
      jobIds.map((jobId) => getJob({ auth, jobId }))
    );
    if (jobs.every((job) => job.finished)) {
      return { jobs, timedOut: false };
    }
    const remaining = deadline - Date.now();
    if (remaining <= 0) {
      return { jobs, timedOut: true };
    }
    await testmuaiApi.sleep(Math.min(HYPEREXECUTE_POLL_MS, remaining));
  }
}

const FAILED_PATTERNS = [
  /^failed$/,
  /^aborted$/,
  /^cancel+ed$/,
  /^skipped$/,
  /time.?out/,
  /timed.?out/,
  /error/,
  /partial/,
];

export const hyperexecute = {
  classify,
  getJob,
  waitForJobs,
};

export type JobOutcome = 'completed' | 'failed' | 'running';

export type JobState = {
  jobId: string;
  jobLink: string;
  status: string;
  finished: boolean;
  succeeded: boolean;
  data: Record<string, unknown>;
};
