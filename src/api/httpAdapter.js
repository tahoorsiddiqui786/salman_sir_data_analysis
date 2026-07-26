/* ============================================================================
   httpAdapter.js — the seam for a real backend.

   Same surface as mockAdapter, every method unimplemented. Swapping adapters
   must never require touching a component, so if you add a method to one
   adapter, add it to the other in the same commit.

   Wire it up by filling in `request()` and replacing each throw with a call.
   ========================================================================= */

const BASE = import.meta.env.VITE_API_BASE || '/api';

// eslint-disable-next-line no-unused-vars
async function request(path, options) {
  throw new NotImplemented(`HTTP adapter is not wired up (${BASE}${path})`);
}

export class NotImplemented extends Error {
  constructor(msg) {
    super(msg || 'NotImplemented');
    this.name = 'NotImplemented';
  }
}

const todo = (name) => () => {
  throw new NotImplemented(`httpAdapter.${name}() — point VITE_API at "mock" or implement this.`);
};

export const httpAdapter = {
  name: 'http',

  getCurrentUser: todo('getCurrentUser'),
  signIn: todo('signIn'),
  signUp: todo('signUp'),
  signOut: todo('signOut'),

  listDatasets: todo('listDatasets'),
  getDataset: todo('getDataset'),
  getDatasetPreview: todo('getDatasetPreview'),
  renameDataset: todo('renameDataset'),
  deleteDataset: todo('deleteDataset'),
  duplicateDataset: todo('duplicateDataset'),

  sniffFile: todo('sniffFile'),
  ingestFile: todo('ingestFile'),

  createSession: todo('createSession'),
  getSession: todo('getSession'),
  readSession: todo('readSession'),
  endSession: todo('endSession'),
  restoreSession: todo('restoreSession'),

  runOperation: todo('runOperation'),
  setCursor: todo('setCursor'),
  truncateFrom: todo('truncateFrom'),
  terminalResult: todo('terminalResult'),

  materialize: todo('materialize'),
  listWorkflows: todo('listWorkflows'),
  saveWorkflow: todo('saveWorkflow'),
  renameWorkflow: todo('renameWorkflow'),
  deleteWorkflow: todo('deleteWorkflow'),
  replayWorkflow: todo('replayWorkflow'),

  guessJoinKeys: todo('guessJoinKeys'),
  previewJoin: todo('previewJoin'),
  commitJoin: todo('commitJoin'),

  saveChart: todo('saveChart'),
  getOverview: todo('getOverview'),
};
