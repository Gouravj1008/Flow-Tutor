import { useState } from 'react';
import { createPortal } from 'react-dom';
import { X, Trash2, PlusCircle, RotateCcw } from 'lucide-react';
import { PipelineToolbar } from './components/PipelineToolbar';
import { PipelineUI } from './components/PipelineUI';
import { SubmitButton } from './components/SubmitButton';
import { AttackLab } from './components/AttackLab';
import { useStore } from './store';

function App() {
  const clearDashboard = useStore((s) => s.clearDashboard);
  const newAutomation = useStore((s) => s.newAutomation);
  const nodes = useStore((s) => s.nodes);
  const execution = useStore((s) => s.execution);
  const [showHome, setShowHome] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [activeSection, setActiveSection] = useState('workflow');

  const handleClear = () => {
    if (nodes.length === 0) return;
    setConfirmClear(true);
  };

  const confirmClearDashboard = () => {
    clearDashboard();
    setConfirmClear(false);
  };

  const handleNewAutomation = () => {
    newAutomation();
    setShowHome(false);
  };

  if (showHome) {
    return (
      <div className="home-screen">
        <div className="home-card">
          <span className="eyebrow">VectorShift</span>
          <h1>Workflow Builder</h1>
          <p className="home-subtitle">
            Build, connect, and validate AI workflow pipelines.
          </p>
          <div className="home-actions">
            <button className="primary-button home-start-button" onClick={handleNewAutomation}>
              <PlusCircle size={18} />
              New Automation
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-left">
          <button
            className="topbar-action topbar-close"
            type="button"
            title="Back to Home"
            onClick={() => setShowHome(true)}
          >
            <X size={18} />
          </button>
          <div>
            <span className="eyebrow">VectorShift</span>
            <h1>{activeSection === 'attackLab' ? 'Attack Lab' : 'Workflow Builder'}</h1>
            <p className="topbar-subtitle">
              Build, connect, and validate AI workflow pipelines.
            </p>
          </div>
        </div>
        <div className="topbar-right">
          <button
            className={`topbar-action ${activeSection === 'attackLab' ? 'is-selected' : ''}`}
            type="button"
            onClick={() => setActiveSection(activeSection === 'attackLab' ? 'workflow' : 'attackLab')}
          >
            {activeSection === 'attackLab' ? 'Workflow Builder' : 'Attack Lab'}
          </button>
          {activeSection === 'workflow' && <>
          <button
            className={`topbar-action topbar-run ${execution.isRunning ? 'is-running' : ''}`}
            type="button"
            title={execution.isRunning ? 'Stop Workflow' : 'Run Workflow'}
            onClick={() =>
              execution.isRunning
                ? useStore.getState().stopExecution()
                : useStore.getState().startExecution()
            }
            disabled={nodes.length === 0 && !execution.isRunning}
          >
            <span>{execution.isRunning ? 'Stop' : 'Run'}</span>
          </button>
          <button
            className={`topbar-action topbar-clear ${nodes.length === 0 ? 'is-disabled' : ''}`}
            type="button"
            title="Clear Dashboard"
            onClick={handleClear}
            disabled={nodes.length === 0}
          >
            <Trash2 size={16} />
            <span>Clear</span>
          </button>
          <button
            className="topbar-action topbar-new-automation"
            type="button"
            title="New Automation"
            onClick={handleNewAutomation}
          >
            <PlusCircle size={16} />
            <span>New Automation</span>
          </button>
          <SubmitButton />
          </>}
        </div>
      </header>
      <main className={activeSection === 'attackLab' ? 'attack-lab-workspace' : 'workspace'}>
        {activeSection === 'attackLab' ? (
          <AttackLab />
        ) : (
          <>
            <PipelineToolbar />
            <PipelineUI />
          </>
        )}
      </main>

      {confirmClear && createPortal(
        <div className="confirm-backdrop" onClick={() => setConfirmClear(false)}>
          <div className="confirm-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="confirm-icon">
              <RotateCcw size={22} />
            </div>
            <h3>Clear Dashboard?</h3>
            <p>This will remove all nodes and edges from the canvas. This action cannot be undone.</p>
            <div className="confirm-actions">
              <button className="secondary-button" onClick={() => setConfirmClear(false)}>Cancel</button>
              <button className="primary-button confirm-danger" onClick={confirmClearDashboard}>Clear All</button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

export default App;
