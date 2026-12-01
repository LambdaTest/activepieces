import { createAction, Property } from '@activepieces/pieces-framework';
import { testmuaiAuth } from '../../common/auth';
import { testmuaiApi } from '../../common/api';
import { testmuaiProps } from '../../common/props';

export const getAgentTestingSuiteResults = createAction({
  auth: testmuaiAuth,
  name: 'get_agent_testing_suite_results',
  displayName: 'Get Agent Testing Suite Results',
  description:
    'Get the latest status, summary stats and per-call results of an Agent Testing suite.',
  audience: 'both',
  aiMetadata: {
    description:
      'Reads the latest run status, overall stats and per-call results of a TestMu AI Agent Testing suite. Read-only and safe to call repeatedly, for example to poll a suite started by Run Agent Testing Suite.',
    idempotent: true,
  },
  props: {
    project: testmuaiProps.agentTestingProject(),
    suite: testmuaiProps.agentTestingSuite(),
    includeCalls: Property.Checkbox({
      displayName: 'Include Per-Call Results',
      required: false,
      defaultValue: true,
    }),
  },
  async run(context) {
    const auth = context.auth.props;
    const { suite: suiteId, includeCalls } = context.propsValue;
    const summary = await testmuaiApi.getAgentTestingSuiteSummary({
      auth,
      suiteId,
    });
    const calls =
      includeCalls === false
        ? undefined
        : await testmuaiApi.getAgentTestingSuiteCalls({ auth, suiteId });
    return {
      suiteId,
      status: testmuaiApi.asString(summary['status']),
      overallStats: summary['overall_stats'] ?? null,
      summary,
      ...(calls ? { calls } : {}),
    };
  },
});
