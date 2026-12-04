export const executePipeline = async ({ nodes, edges, signal }) => {
  let response;
  try {
    response = await fetch('/pipelines/execute', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ nodes, edges }),
      signal,
    });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    if (error instanceof TypeError) {
      throw new Error('Cannot reach the workflow backend. Confirm FastAPI is running on port 8000.');
    }
    throw error;
  }

  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error('The workflow server returned an invalid response.');
  }

  if (!response.ok) {
    const detail = payload?.detail;
    const message = typeof detail === 'string' ? detail : detail?.message;
    const error = new Error(message || `Workflow execution failed (HTTP ${response.status}).`);
    error.nodeId = typeof detail === 'object' ? detail?.node_id : undefined;
    throw error;
  }

  return payload;
};
