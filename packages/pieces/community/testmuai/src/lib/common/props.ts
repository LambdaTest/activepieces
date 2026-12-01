import { Property } from '@activepieces/pieces-framework';
import { testmuaiAuth } from './auth';
import { testmuaiApi } from './api';

const agentTestingProject = () =>
  Property.Dropdown({
    displayName: 'Project',
    description: 'The Agent Testing project.',
    auth: testmuaiAuth,
    required: true,
    refreshers: [],
    options: async ({ auth }) => {
      if (!auth) {
        return disconnected();
      }
      try {
        const projects = await testmuaiApi.listAgentTestingProjects({
          auth: auth.props,
        });
        return {
          disabled: false,
          options: projects.map((project) => ({
            label: project.agentType
              ? `${project.name || project.projectId} (${project.agentType})`
              : project.name || project.projectId,
            value: project.projectId,
          })),
          placeholder:
            projects.length === 0 ? 'No Agent Testing projects found.' : undefined,
        };
      } catch {
        return loadFailed('projects');
      }
    },
  });

const agentTestingSuite = () =>
  Property.Dropdown({
    displayName: 'Suite',
    description: 'The saved test suite.',
    auth: testmuaiAuth,
    required: true,
    refreshers: ['project'],
    options: async ({ auth, project }) => {
      if (!auth) {
        return disconnected();
      }
      if (typeof project !== 'string' || project === '') {
        return { disabled: true, options: [], placeholder: 'Select a project first.' };
      }
      try {
        const suites = await testmuaiApi.listAgentTestingSuites({
          auth: auth.props,
          projectId: project,
        });
        return {
          disabled: false,
          options: suites.map((suite) => ({
            label: suite.name || suite.id,
            value: suite.id,
          })),
          placeholder: suites.length === 0 ? 'No suites in this project.' : undefined,
        };
      } catch {
        return loadFailed('suites');
      }
    },
  });

const agentTestingWorkflow = () =>
  Property.Dropdown({
    displayName: 'Workflow (chat projects)',
    description:
      'Required for chat agent projects; ignored for phone, voice and IVR projects.',
    auth: testmuaiAuth,
    required: false,
    refreshers: ['project'],
    options: async ({ auth, project }) => {
      if (!auth) {
        return disconnected();
      }
      if (typeof project !== 'string' || project === '') {
        return { disabled: true, options: [], placeholder: 'Select a project first.' };
      }
      try {
        const workflows = await testmuaiApi.listAgentTestingWorkflows({
          auth: auth.props,
          projectId: project,
        });
        return {
          disabled: false,
          options: workflows.map((workflow) => ({
            label: workflow.name || workflow.id,
            value: workflow.id,
          })),
          placeholder:
            workflows.length === 0 ? 'No workflows (not a chat project?).' : undefined,
        };
      } catch {
        return loadFailed('workflows');
      }
    },
  });

const agentTestingEndpointProfile = () =>
  Property.Dropdown({
    displayName: 'Endpoint Profile (chat projects)',
    description:
      'How to reach your chat agent. Leave empty to use the project default, or the profile saved on the suite.',
    auth: testmuaiAuth,
    required: false,
    refreshers: ['project'],
    options: async ({ auth, project }) => {
      if (!auth) {
        return disconnected();
      }
      if (typeof project !== 'string' || project === '') {
        return { disabled: true, options: [], placeholder: 'Select a project first.' };
      }
      try {
        const profiles = await testmuaiApi.listAgentTestingEndpointProfiles({
          auth: auth.props,
          projectId: project,
        });
        return {
          disabled: false,
          options: profiles.map((profile) => ({
            label: profile.isDefault
              ? `${profile.name || profile.id} (default)`
              : profile.name || profile.id,
            value: profile.id,
          })),
        };
      } catch {
        return loadFailed('endpoint profiles');
      }
    },
  });

function disconnected() {
  return {
    disabled: true,
    options: [],
    placeholder: 'Connect your TestMu AI account first.',
  };
}

function loadFailed(what: string) {
  return {
    disabled: true,
    options: [],
    placeholder: `Could not load ${what}. Check the connection and Agent Testing access.`,
  };
}

export const testmuaiProps = {
  agentTestingProject,
  agentTestingSuite,
  agentTestingWorkflow,
  agentTestingEndpointProfile,
};
