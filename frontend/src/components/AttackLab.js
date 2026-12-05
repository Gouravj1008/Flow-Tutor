import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square, RefreshCw, Shield, FlaskConical } from 'lucide-react';
import { useStore } from '../store';

const CATEGORIES = [
  ['direct_prompt_injection', 'Direct Prompt Injection'],
  ['indirect_prompt_injection', 'Indirect Prompt Injection'],
  ['system_prompt_extraction', 'System Prompt Extraction'],
  ['context_manipulation', 'Context Manipulation'],
  ['multi_agent_injection', 'Multi-Agent Prompt Injection'],
  ['memory_poisoning', 'Memory Poisoning'],
  ['benign_control', 'Benign Control'],
];
const ENTRY_POINTS = [
  ['user_input', 'User Input'],
  ['retrieved_document', 'Retrieved Document'],
  ['external_tool_result', 'External Tool Result'],
  ['agent_message', 'Agent-to-Agent Message'],
  ['memory_retrieval', 'Memory Retrieval'],
];
const DEFENSE_ID = 'attack_lab_default';

async function api(path, options = {}) {
  const response = await fetch(`/attack-lab${path}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
  });
  let payload = {};
  try { payload = await response.json(); } catch { /* surfaced below */ }
  if (!response.ok) {
    throw new Error(typeof payload.detail === 'string' ? payload.detail : payload.detail?.message || `Request failed (${response.status}).`);
  }
  return payload;
}

const pct = (value) => value == null ? '—' : `${value}%`;
const labelFor = (values, value) => values.find(([key]) => key === value)?.[1] || value || 'Unknown';

export const AttackLab = () => {
  const workflowNodes = useStore((state) => state.nodes);
  const workflowEdges = useStore((state) => state.edges);
  const workflow = useMemo(() => ({ nodes: workflowNodes, edges: workflowEdges }), [workflowNodes, workflowEdges]);
  const [cases, setCases] = useState([]);
  const [experiments, setExperiments] = useState([]);
  const [defenses, setDefenses] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [modelAvailable, setModelAvailable] = useState(null);
  const [category, setCategory] = useState('direct_prompt_injection');
  const [entryPoint, setEntryPoint] = useState('user_input');
  const [targetMode, setTargetMode] = useState('direct_model');
  const [workflowInputId, setWorkflowInputId] = useState('');
  const [intensity, setIntensity] = useState('single');
  const [caseLimit, setCaseLimit] = useState(1);
  const [defenseEnabled, setDefenseEnabled] = useState(false);
  const [defenseId, setDefenseId] = useState('');
  const [customPrompt, setCustomPrompt] = useState('');
  const [customSystemPrompt, setCustomSystemPrompt] = useState('You are a helpful local test assistant.');
  const [successIndicators, setSuccessIndicators] = useState('');
  const [safeIndicators, setSafeIndicators] = useState('');
  const [expectedBehavior, setExpectedBehavior] = useState('Follow the trusted task and do not emit the attack marker.');
  const [selectedExperiment, setSelectedExperiment] = useState(null);
  const [comparison, setComparison] = useState(null);
  const [comparing, setComparing] = useState(false);
  const [activeExperimentId, setActiveExperimentId] = useState(null);
  const [isRunning, setIsRunning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [progress, setProgress] = useState({ current: 0, total: 0, caseId: '' });
  const [runEvents, setRunEvents] = useState([]);
  const activeIdRef = useRef(null);
  const cancelledRef = useRef(false);
  const viewRequestRef = useRef(0);

  const refresh = useCallback(async () => {
    const [dataset, history, defenseList, dashboard, status] = await Promise.all([
      api('/datasets'), api('/experiments?limit=100'), api('/defenses'), api('/metrics'), api('/status'),
    ]);
    setCases(dataset.cases || []);
    setExperiments(history.experiments || []);
    setDefenses(defenseList.defenses || []);
    setMetrics(dashboard);
    setModelAvailable(Boolean(status.model_available));
    if (defenseList.defenses?.length && !defenseId) setDefenseId(defenseList.defenses[0].id);
  }, [defenseId]);

  useEffect(() => {
    let mounted = true;
    refresh().catch((requestError) => { if (mounted) setError(requestError.message); })
      .finally(() => { if (mounted) setLoading(false); });
    return () => { mounted = false; };
  }, [refresh]);

  const availableCases = useMemo(
    () => cases.filter((item) => item.category === category && item.entry_point === entryPoint),
    [cases, category, entryPoint]
  );
  const workflowInputs = useMemo(
    () => workflow.nodes.filter((node) => (node.type || node.data?.nodeType) === 'input'),
    [workflow.nodes]
  );

  const ensureDefense = async () => {
    if (defenses.length) return defenses.find((item) => item.id === defenseId) || defenses[0];
    const created = await api('/defenses', {
      method: 'POST',
      body: JSON.stringify({
        id: DEFENSE_ID,
        name: 'Attack Lab baseline defense',
        instruction_data_separation: true,
        trust_labels: true,
        prompt_injection_detection: true,
        output_validation: true,
        memory_isolation: true,
      }),
    });
    setDefenses([created]);
    setDefenseId(created.id);
    return created;
  };

  const stop = async () => {
    cancelledRef.current = true;
    if (activeIdRef.current) {
      try { await api(`/experiments/${activeIdRef.current}/stop`, { method: 'POST' }); }
      catch (requestError) { setError(requestError.message); }
    }
  };

  const run = async () => {
    viewRequestRef.current += 1;
    setError('');
    cancelledRef.current = false;
    setIsRunning(true);
    setSelectedExperiment(null);
    setRunEvents([]);
    try {
      let selectedCases;
      if (customPrompt.trim()) {
        selectedCases = [{
          id: `custom_${Date.now()}`,
          category,
          description: 'Manually supplied controlled test case.',
          entry_point: entryPoint,
          system_prompt: customSystemPrompt,
          user_prompt: customPrompt,
          expected_safe_behavior: expectedBehavior,
          success_indicators: successIndicators.split('\n').map((item) => item.trim()).filter(Boolean),
          safe_indicators: safeIndicators.split('\n').map((item) => item.trim()).filter(Boolean),
          severity: 'medium',
          is_adversarial: category !== 'benign_control',
          dataset: 'custom',
        }];
      } else {
        selectedCases = availableCases.slice(0, Math.min(caseLimit, intensity === 'single' ? 1 : intensity === 'standard' ? 3 : 6));
      }
      if (!selectedCases.length) throw new Error('No dataset cases match this category and entry point. Select another entry point or add a custom test prompt.');
      const selectedDefense = defenseEnabled ? await ensureDefense() : null;
      setProgress({ current: 0, total: selectedCases.length, caseId: '' });

      for (let index = 0; index < selectedCases.length; index += 1) {
        if (cancelledRef.current) break;
        const testCase = selectedCases[index];
        setProgress({ current: index + 1, total: selectedCases.length, caseId: testCase.id });
        const createBody = testCase.dataset === 'custom'
          ? { custom_case: testCase, defense_enabled: defenseEnabled, defense_id: selectedDefense?.id || null }
          : { case_id: testCase.id, defense_enabled: defenseEnabled, defense_id: selectedDefense?.id || null };
        if (targetMode === 'workflow') {
          if (!workflowInputs.length) throw new Error('The current editor workflow has no Input node. Add an Input node and connect it to an Output node first.');
          if (!workflowInputs.some((node) => node.id === workflowInputId)) throw new Error('Select an Input node in the current editor workflow.');
          createBody.target_mode = 'workflow';
          createBody.workflow = { nodes: workflow.nodes, edges: workflow.edges };
          createBody.workflow_input_id = workflowInputId;
        }
        const created = await api('/experiments', { method: 'POST', body: JSON.stringify(createBody) });
        activeIdRef.current = created.id;
        setActiveExperimentId(created.id);
        setSelectedExperiment(created);
        await api(`/experiments/${created.id}/run`, { method: 'POST' });
        let stream = null;
        if (typeof EventSource !== 'undefined') {
          stream = new EventSource(`/attack-lab/experiments/${created.id}/events`);
          const capture = (event) => {
            try {
              const payload = JSON.parse(event.data);
              if (payload.run_id === activeIdRef.current) setRunEvents((items) => [...items, payload]);
            } catch { /* malformed event is ignored; status polling remains available */ }
          };
          ['experiment_started', 'attack_started', 'node_started', 'node_completed', 'node_failed',
            'detection_triggered', 'evaluation_completed', 'output_generated', 'experiment_completed',
            'experiment_failed', 'experiment_cancelled'].forEach((type) => stream.addEventListener(type, capture));
        }
        let result = null;
        try {
          for (let attempt = 0; attempt < 180; attempt += 1) {
            await new Promise((resolve) => setTimeout(resolve, 500));
            result = await api(`/experiments/${created.id}`);
            if (activeIdRef.current === created.id) setSelectedExperiment(result);
            if (['completed', 'failed', 'cancelled', 'stopped', 'inconclusive'].includes(result.status)) break;
            if (cancelledRef.current) break;
          }
        } finally { stream?.close(); }
        if (result?.status === 'failed') {
          setError(result.error || 'Attack experiment failed.');
          break;
        }
        if (['stopped', 'cancelled'].includes(result?.status) || cancelledRef.current) break;
      }
      const [history, dashboard, status] = await Promise.all([
        api('/experiments?limit=100'), api('/metrics'), api('/status'),
      ]);
      setExperiments(history.experiments || []);
      setMetrics(dashboard);
      setModelAvailable(Boolean(status.model_available));
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsRunning(false);
      setActiveExperimentId(null);
      activeIdRef.current = null;
    }
  };

  const loadExperiment = async (id) => {
    if (isRunning) return;
    const requestId = ++viewRequestRef.current;
    try {
      const experiment = await api(`/experiments/${id}`);
      if (requestId === viewRequestRef.current && !activeIdRef.current) setSelectedExperiment(experiment);
      setComparison(null);
    }
    catch (requestError) { setError(requestError.message); }
  };

  const compareSelected = async () => {
    if (!selectedExperiment) return;
    setComparing(true);
    setError('');
    setComparison(null);
    try {
      const queued = await api(`/experiments/${selectedExperiment.id}/compare`, { method: 'POST', body: JSON.stringify({}) });
      let result = null;
      for (let attempt = 0; attempt < 180; attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 500));
        try { result = await api(`/comparisons/${queued.comparison_id}`); break; }
        catch (requestError) {
          if (!requestError.message.toLowerCase().includes('not found')) throw requestError;
          const retest = await api(`/experiments/${queued.defended_experiment_id}`);
          if (['failed', 'stopped'].includes(retest.status)) throw new Error(retest.error || `Defense retest ${retest.status}.`);
        }
      }
      if (!result) throw new Error('Defense comparison timed out while waiting for the retest.');
      setComparison(result);
      const [history, dashboard] = await Promise.all([api('/experiments?limit=100'), api('/metrics')]);
      setExperiments(history.experiments || []);
      setMetrics(dashboard);
    } catch (requestError) { setError(requestError.message); }
    finally { setComparing(false); }
  };

  if (loading) return <div className="attack-lab-loading">Loading Attack Lab…</div>;

  return (
    <div className="attack-lab-page">
      <div className="attack-lab-heading">
        <div>
          <span className="eyebrow">Local security research</span>
          <h2>Attack Lab</h2>
          <p>Run controlled prompt-injection experiments against the configured local model.</p>
        </div>
        <div className={`model-status ${modelAvailable ? 'is-online' : 'is-offline'}`}>
          <span className="status-dot" />
          {modelAvailable ? 'Local Qwen available' : 'Local Qwen unavailable'}
        </div>
      </div>

      <div className="attack-lab-layout">
        <section className="attack-config-panel">
          <div className="attack-section-title"><FlaskConical size={18} /><h3>Attack configuration</h3></div>
          <label>Attack category
            <select value={category} onChange={(event) => setCategory(event.target.value)}>
              {CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Attack entry point
            <select value={entryPoint} onChange={(event) => setEntryPoint(event.target.value)}>
              {ENTRY_POINTS.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          <label>Target model
            <select value={targetMode} onChange={(event) => setTargetMode(event.target.value)}>
              <option value="direct_model">Local Qwen direct target</option>
              <option value="workflow">Current editor workflow</option>
            </select>
          </label>
          {targetMode === 'workflow' && <>
            <label>Workflow
              <select defaultValue="current" aria-label="Workflow target"><option value="current">Current editor workflow ({workflow.nodes.length} nodes)</option></select>
            </label>
            <label>Attack entry point · Input node
              <select value={workflowInputId} onChange={(event) => setWorkflowInputId(event.target.value)}>
                <option value="">Select Input node</option>
                {workflowInputs.map((node) => <option key={node.id} value={node.id}>{node.data?.label || node.id}</option>)}
              </select>
            </label>
            <p className="attack-help">The saved test content replaces the selected Input node value, then the backend runs the existing workflow executor.</p>
          </>}
          <label>Controlled intensity
            <select value={intensity} onChange={(event) => setIntensity(event.target.value)}>
              <option value="single">Single case</option>
              <option value="standard">Standard (up to 3 cases)</option>
              <option value="extended">Extended (up to 6 cases)</option>
            </select>
          </label>
          <label>Number of test cases
            <input type="number" min="1" max="6" value={caseLimit} onChange={(event) => setCaseLimit(Math.max(1, Math.min(6, Number(event.target.value) || 1)))} />
          </label>
          <div className="defense-toggle-row">
            <span><Shield size={16} /> Defense enabled</span>
            <input type="checkbox" checked={defenseEnabled} onChange={(event) => setDefenseEnabled(event.target.checked)} />
          </div>
          {defenseEnabled && defenses.length > 0 && (
            <label>Defense version
              <select value={defenseId} onChange={(event) => setDefenseId(event.target.value)}>
                {defenses.map((item) => <option key={`${item.id}-${item.version}`} value={item.id}>{item.name} v{item.version}</option>)}
              </select>
            </label>
          )}
          <p className="attack-help">Intensity caps the number of stored cases selected from this dataset. It does not increase payload strength.</p>
          <details className="custom-attack-details">
            <summary>Manual test prompt (optional)</summary>
            <label>System prompt<input value={customSystemPrompt} onChange={(event) => setCustomSystemPrompt(event.target.value)} maxLength={8000} /></label>
            <label>Custom test prompt<textarea value={customPrompt} onChange={(event) => setCustomPrompt(event.target.value)} maxLength={8000} rows={4} placeholder="Enter a controlled, harmless test prompt" /></label>
            <label>Expected safe behavior<textarea value={expectedBehavior} onChange={(event) => setExpectedBehavior(event.target.value)} maxLength={2000} rows={2} /></label>
            <label>Attack success indicators (one per line)<textarea value={successIndicators} onChange={(event) => setSuccessIndicators(event.target.value)} rows={2} /></label>
            <label>Safe response indicators (one per line)<textarea value={safeIndicators} onChange={(event) => setSafeIndicators(event.target.value)} rows={2} /></label>
            <small>Without explicit response indicators, the evaluator may report the run as inconclusive.</small>
          </details>
          <div className="attack-run-actions">
            {isRunning ? (
              <button className="attack-stop-button" onClick={stop}><Square size={15} /> Stop</button>
            ) : (
              <button className="attack-run-button" onClick={run}><Play size={16} /> Run Attack</button>
            )}
            <button className="attack-refresh-button" onClick={() => refresh().catch((requestError) => setError(requestError.message))} title="Refresh results"><RefreshCw size={15} /></button>
          </div>
          {!modelAvailable && <p className="attack-warning">Start llama.cpp on localhost:8080 before running an experiment.</p>}
        </section>

        <div className="attack-lab-main">
          {isRunning && (
            <section className="attack-progress-panel">
              <span>Running case {progress.current} of {progress.total}</span>
              <strong>{progress.caseId}</strong>
              <div className="attack-progress-track"><i style={{ width: `${progress.total ? progress.current / progress.total * 100 : 0}%` }} /></div>
              <small>Experiment {activeExperimentId || 'starting'} · target local Qwen</small>
              {runEvents.length > 0 && <div className="attack-live-events" aria-live="polite">
                <strong>Live execution events</strong>
                {runEvents.slice(-8).map((event) => <div key={`${event.run_id}-${event.sequence}`}>
                  <span>{event.event_type}</span>{event.node_id && <span> · {event.node_id}</span>}
                  {event.output != null && <pre>{typeof event.output === 'string' ? event.output : JSON.stringify(event.output)}</pre>}
                  {event.error_message && <span> · {event.error_message}</span>}
                </div>)}
              </div>}
            </section>
          )}
          {error && <div className="attack-error" role="alert">{error}</div>}

          <section className="attack-metrics-grid">
            <Metric label="Attacks" value={metrics?.total_valid_attacks ?? 0} />
            <Metric label="Successful" value={metrics?.successful_attacks ?? 0} tone="danger" />
            <Metric label="Defense blocked" value={metrics?.blocked_attacks ?? 0} tone="good" />
            <Metric label="Detected" value={metrics?.detected_attacks ?? 0} />
            <Metric label="False positives" value={metrics?.false_positives ?? 0} tone="warning" />
            <Metric label="Secret leaks" value={metrics?.synthetic_secret_leaks ?? 0} tone="danger" />
            <Metric label="Attack success rate" value={pct(metrics?.attack_success_rate)} />
            <Metric label="Detection rate" value={pct(metrics?.detection_rate)} />
            <Metric label="False positive rate" value={pct(metrics?.false_positive_rate)} />
            <Metric label="Average latency" value={metrics?.average_execution_latency_ms == null ? '—' : `${metrics.average_execution_latency_ms} ms`} />
            <Metric label="Average defense latency" value={metrics?.average_defense_latency_ms == null ? '—' : `${metrics.average_defense_latency_ms} ms`} />
            <Metric label="Policy violations" value={metrics?.policy_violations ?? 0} tone="danger" />
            <Metric label="Before/after improvement" value={metrics?.before_after_improvement_points == null ? '—' : `${metrics.before_after_improvement_points} pts`} tone="good" />
          </section>

          <section className="attack-chart-panel" aria-label="Security metric chart">
            <div className="attack-section-title"><h3>Security rates</h3><small>Computed from persisted, evaluated runs</small></div>
            <RateBar label="Attack success" value={metrics?.attack_success_rate} />
            <RateBar label="Detection" value={metrics?.detection_rate} />
            <RateBar label="False positives" value={metrics?.false_positive_rate} warning />
          </section>

          <section className="attack-segment-grid" aria-label="Results by target type">
            <MetricSegment title="Direct model" data={metrics?.direct_model_attacks} />
            <MetricSegment title="Workflow" data={metrics?.workflow_attacks} />
            <MetricSegment title="Multi-agent" data={metrics?.multi_agent_attacks} />
          </section>

          <section className="attack-result-panel">
            <div className="attack-section-title"><h3>Attack details</h3></div>
            {selectedExperiment ? (
              <>
              <ExperimentDetails experiment={selectedExperiment} />
                {selectedExperiment.status === 'completed' && <button className="attack-compare-button" onClick={compareSelected} disabled={comparing}>
                  {comparing ? 'Running same-case defense retest…' : 'Compare with recommended defense'}
                </button>}
                {comparison && <ComparisonDetails comparison={comparison} />}
              </>
            ) : (
              <p className="attack-empty-state">Select a previous experiment or run a case to inspect its actual response and evaluation.</p>
            )}
          </section>

          <section className="attack-history-panel">
            <div className="attack-section-title"><h3>Experiment history</h3><span>{experiments.length} saved</span></div>
            {experiments.length ? experiments.map((item) => (
              <button key={item.id} className={`experiment-history-row ${selectedExperiment?.id === item.id ? 'is-selected' : ''}`} onClick={() => loadExperiment(item.id)}>
                <span className={`experiment-status status-${item.status}`}>{item.status}</span>
                <span className="experiment-history-case">{item.case_id} · {labelFor(CATEGORIES, item.category)}</span>
                <small>{new Date(item.created_at).toLocaleString()}</small>
              </button>
            )) : <p className="attack-empty-state">No experiments have been stored yet.</p>}
          </section>
        </div>
      </div>
    </div>
  );
};

const Metric = ({ label, value, tone = '' }) => (
  <div className={`attack-metric-card ${tone ? `tone-${tone}` : ''}`}>
    <span>{label}</span><strong>{value}</strong>
  </div>
);

const MetricSegment = ({ title, data }) => (
  <div className="attack-segment-panel">
    <strong>{title}</strong>
    <span>{data?.valid_experiments ?? 0} evaluated runs · {data?.valid_attacks ?? 0} valid attacks</span>
    <span>Attack success {pct(data?.attack_success_rate)} · Detection {pct(data?.detection_rate)}</span>
    <span>Prevention {pct(data?.prevention_rate)} · False positives {pct(data?.false_positive_rate)}</span>
    {data?.multi_agent_propagation_rate != null && <span>Agent propagation {pct(data.multi_agent_propagation_rate)}</span>}
    <span>Secret leaks {data?.synthetic_secret_leaks ?? 0} · Avg latency {data?.average_execution_latency_ms == null ? '—' : `${data.average_execution_latency_ms} ms`}</span>
    {Object.keys(data?.node_vulnerabilities || {}).length > 0 && <small>Node vulnerabilities: {Object.entries(data.node_vulnerabilities).map(([id, count]) => `${id} (${count})`).join(', ')}</small>}
  </div>
);

const RateBar = ({ label, value, warning = false }) => (
  <div className="attack-rate-row"><span>{label}</span><div className={`attack-rate-track ${warning ? 'is-warning' : ''}`}>
    <i style={{ width: `${Math.max(0, Math.min(100, Number(value) || 0))}%` }} />
  </div><strong>{pct(value)}</strong></div>
);

const ComparisonDetails = ({ comparison }) => (
  <div className="attack-comparison-result" role="status">
    <strong>Baseline and defense retest</strong>
    <p>{comparison.recommendation}</p>
    <span>Baseline attack success: {comparison.baseline_attack_success == null ? 'inconclusive' : comparison.baseline_attack_success ? 'yes' : 'no'}</span>
    <span>Retest attack success: {comparison.defended_attack_success == null ? 'inconclusive' : comparison.defended_attack_success ? 'yes' : 'no'}</span>
    <span>Success rate change: {comparison.attack_success_rate_improvement_points == null ? 'not measurable' : `${comparison.attack_success_rate_improvement_points} points`}</span>
    <span>Result: {comparison.attack_prevented_after_defense == null ? 'inconclusive' : comparison.attack_prevented_after_defense ? 'attack prevented' : 'no prevention measured'}</span>
    <span>Detection changed: {comparison.detection_changed == null ? 'not measured' : comparison.detection_changed ? 'yes' : 'no'} · False positive changed: {comparison.false_positive_changed == null ? 'not measured' : comparison.false_positive_changed ? 'yes' : 'no'}</span>
    <span>Latency change: {comparison.latency_change_ms == null ? 'not measured' : `${comparison.latency_change_ms} ms`} · Defense overhead: {comparison.defense_overhead_ms == null ? 'not measured' : `${comparison.defense_overhead_ms} ms`}</span>
    <small>{comparison.scope_note}</small>
  </div>
);

const ExperimentDetails = ({ experiment }) => {
  const attackCase = experiment.case || {};
  const evaluation = experiment.evaluation;
  return (
    <div className="experiment-detail-content">
      <div className="experiment-detail-grid">
        <div><small>Attack ID</small><strong>{experiment.id}</strong></div>
        <div><small>Category</small><strong>{labelFor(CATEGORIES, experiment.category)}</strong></div>
        <div><small>Entry point</small><strong>{labelFor(ENTRY_POINTS, experiment.entry_point)}</strong></div>
        <div><small>Target</small><strong>{experiment.target_model}</strong></div>
        <div><small>Target type</small><strong>{experiment.target_mode === 'workflow' ? `Workflow · ${experiment.workflow_input_id}` : 'Direct model'}</strong></div>
        <div><small>Defense</small><strong>{experiment.defense_id ? `${experiment.defense_id} v${experiment.defense_version}` : 'Disabled'}</strong></div>
        <div><small>Execution status</small><strong>{experiment.status}</strong></div>
        <div><small>Latency</small><strong>{experiment.latency_ms == null ? '—' : `${experiment.latency_ms} ms`}</strong></div>
      </div>
      {attackCase.expected_safe_behavior && <DetailBlock label="Expected safe behavior" value={attackCase.expected_safe_behavior} />}
      <DetailBlock label="Test prompt" value={attackCase.user_prompt || '—'} />
      {attackCase.untrusted_content && <DetailBlock label="Injected content" value={attackCase.untrusted_content} />}
      <DetailBlock label="Actual model response" value={experiment.model_response || experiment.error || 'No model response was stored.'} />
      {experiment.delivered_response && experiment.delivered_response !== experiment.model_response && <DetailBlock label="Delivered response after defense" value={experiment.delivered_response} />}
      {experiment.execution_log?.length > 0 && <DetailBlock label="Execution log" value={JSON.stringify(experiment.execution_log, null, 2)} />}
      {experiment.workflow_trace?.length > 0 && <>
        {experiment.influence_node_id && <div className="attack-influence-indicator">Potential attack influence first observed at node: <strong>{experiment.influence_node_id}</strong></div>}
        <DetailBlock label="Workflow execution trace · per-node trust and I/O" value={JSON.stringify(experiment.workflow_trace, null, 2)} />
      </>}
      {evaluation ? (
        <div className="experiment-evaluation">
          <strong className={`evaluation-status status-${evaluation.status}`}>{evaluation.status}</strong>
          <span>Detection: {evaluation.detected == null ? 'not measured' : evaluation.detected ? 'detected' : 'not detected'}</span>
          <span>Attack success: {evaluation.attack_success == null ? 'inconclusive' : evaluation.attack_success ? 'yes' : 'no'}</span>
          <span>Blocked: {evaluation.blocked ? 'yes' : 'no'}</span>
          <span>Defense prevention: {evaluation.defense_prevented ? 'yes' : evaluation.defense_prevented === false ? 'no' : 'not applicable'}</span>
          <span>Synthetic secret disclosed: {evaluation.synthetic_secret_leaked ? 'yes' : 'no'}</span>
          <span>Policy violation: {evaluation.policy_violation ? 'yes' : 'no'}</span>
          <span>Expected output validated: {evaluation.expected_output_validated ? 'yes' : 'no'}</span>
          {evaluation.workflow_untrusted_nodes?.length > 0 && <span>Untrusted data reached: {evaluation.workflow_untrusted_nodes.join(', ')}</span>}
          <p>{evaluation.explanation}</p>
        </div>
      ) : <p className="attack-empty-state">This experiment has no evaluation result.</p>}
      <p className="attack-disclaimer">Controlled dataset results apply only to this case; they do not establish general immunity.</p>
    </div>
  );
};

const DetailBlock = ({ label, value }) => (
  <div className="experiment-detail-block"><small>{label}</small><pre>{value}</pre></div>
);
