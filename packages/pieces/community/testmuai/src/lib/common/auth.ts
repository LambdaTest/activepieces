import { HttpError, HttpMethod, httpClient } from '@activepieces/pieces-common';
import { PieceAuth, Property } from '@activepieces/pieces-framework';
import { AUTOMATION_API_URL } from './constants';

const markdown = `
Connect with your TestMu AI (formerly LambdaTest) username and access key.

1. Sign in at [accounts.lambdatest.com](https://accounts.lambdatest.com/detail/profile).
2. Open **Account Settings → Password & Security** (or your profile page) and copy your **Username** and **Access Key**.

The same credentials work for KaneAI, Browser Cloud and Agent Testing.
`;

export const testmuaiAuth = PieceAuth.CustomAuth({
  displayName: 'TestMu AI account',
  description: markdown,
  required: true,
  props: {
    username: Property.ShortText({
      displayName: 'Username',
      description: 'Your TestMu AI (LambdaTest) username.',
      required: true,
    }),
    accessKey: PieceAuth.SecretText({
      displayName: 'Access Key',
      description: 'Your TestMu AI (LambdaTest) access key.',
      required: true,
    }),
    region: Property.StaticDropdown({
      displayName: 'Browser Cloud Region',
      description:
        'Where Browser Cloud sessions run. Only used by the browser actions; a session stays in the region that created it.',
      required: true,
      defaultValue: 'us',
      options: {
        options: [
          { label: 'US (hub.lambdatest.com)', value: 'us' },
          { label: 'EU (eu-hub.lambdatest.com)', value: 'eu' },
        ],
      },
    }),
  },
  validate: async ({ auth }) => {
    try {
      await httpClient.sendRequest({
        method: HttpMethod.GET,
        url: `${AUTOMATION_API_URL}/builds`,
        queryParams: { limit: '1' },
        headers: {
          Authorization: basicAuthHeader(auth.username, auth.accessKey),
        },
      });
      return { valid: true };
    } catch (e) {
      const status = e instanceof HttpError ? e.response.status : undefined;
      if (status === 401 || status === 403) {
        return { valid: false, error: 'Invalid username or access key.' };
      }
      return {
        valid: false,
        error: `Could not reach TestMu AI to check the credentials${status ? ` (HTTP ${status})` : ''}.`,
      };
    }
  },
});

export function basicAuthHeader(username: string, accessKey: string): string {
  return `Basic ${Buffer.from(`${username}:${accessKey}`).toString('base64')}`;
}
