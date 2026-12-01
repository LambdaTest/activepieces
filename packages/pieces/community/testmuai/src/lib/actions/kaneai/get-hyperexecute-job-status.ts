import { createAction, Property } from '@activepieces/pieces-framework';
import { testmuaiAuth } from '../../common/auth';
import { hyperexecute } from '../../common/hyperexecute';

export const getHyperexecuteJobStatus = createAction({
  auth: testmuaiAuth,
  name: 'get_hyperexecute_job_status',
  displayName: 'Get HyperExecute Job Status',
  description:
    'Get the status of a HyperExecute job, such as one started by Run KaneAI Test Run.',
  audience: 'both',
  aiMetadata: {
    description:
      'Reads the current status of a HyperExecute job by job ID. Returns the raw status, whether the job has finished, and whether it completed. Read-only and safe to call repeatedly.',
    idempotent: true,
  },
  props: {
    jobId: Property.ShortText({
      displayName: 'Job ID',
      description:
        'The jobId (web) or appJobId (mobile) returned by Run KaneAI Test Run.',
      required: true,
    }),
  },
  async run(context) {
    return hyperexecute.getJob({
      auth: context.auth.props,
      jobId: context.propsValue.jobId.trim(),
    });
  },
});
