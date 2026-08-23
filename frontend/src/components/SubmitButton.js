import { useState } from 'react';
import { useStore } from '../store';
import { motion, AnimatePresence } from 'framer-motion';
import { createPortal } from 'react-dom';

const ReportCardModal = ({ result, details, onClose }) => {
  return createPortal(
    <div 
      style={{
        position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, 
        backgroundColor: 'rgba(0,0,0,0.6)', backdropFilter: 'blur(6px)',
        display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999
      }} 
      onClick={onClose}
    >
      <motion.div 
        initial={{ opacity: 0, scale: 0.95, y: 20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 20 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        onClick={(e) => e.stopPropagation()}
        style={{
          background: 'linear-gradient(145deg, #1e293b, #0f172a)',
          padding: '32px', borderRadius: '24px', border: '1px solid #334155',
          boxShadow: '0 25px 50px -12px rgba(0,0,0,0.5)',
          color: 'white', fontFamily: 'inherit', minWidth: '400px', maxWidth: '500px',
        }}
      >
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <h2 style={{ margin: '0 0 8px', fontSize: '26px', fontWeight: '600', color: '#f8fafc' }}>
            Pipeline Analysis
          </h2>
          <p style={{ margin: 0, color: '#94a3b8', fontSize: '14px' }}>
            Detailed structural report of your workflow
          </p>
        </div>
        
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '24px' }}>
          <div style={{ background: 'rgba(255,255,255,0.03)', padding: '20px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)', textAlign: 'center' }}>
            <div style={{ fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94a3b8', marginBottom: '8px' }}>Total Nodes</div>
            <div style={{ fontSize: '42px', fontWeight: '700', color: '#38bdf8', lineHeight: 1 }}>{result.num_nodes}</div>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.03)', padding: '20px', borderRadius: '16px', border: '1px solid rgba(255,255,255,0.05)', textAlign: 'center' }}>
            <div style={{ fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94a3b8', marginBottom: '8px' }}>Total Edges</div>
            <div style={{ fontSize: '42px', fontWeight: '700', color: '#a855f7', lineHeight: 1 }}>{result.num_edges}</div>
          </div>
        </div>

        {Object.keys(details.nodeTypes).length > 0 && (
          <div style={{ background: 'rgba(255,255,255,0.02)', padding: '16px', borderRadius: '16px', marginBottom: '24px', border: '1px solid rgba(255,255,255,0.05)' }}>
            <div style={{ fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.05em', color: '#94a3b8', marginBottom: '12px' }}>Node Composition</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {Object.entries(details.nodeTypes).map(([type, count]) => (
                <span key={type} style={{ 
                  background: 'rgba(56, 189, 248, 0.1)', color: '#7dd3fc', 
                  padding: '4px 10px', borderRadius: '8px', fontSize: '13px', fontWeight: '500', border: '1px solid rgba(56, 189, 248, 0.2)'
                }}>
                  {type}: {count}
                </span>
              ))}
            </div>
          </div>
        )}
        
        <div style={{ 
          background: result.is_dag ? 'rgba(34, 197, 94, 0.05)' : 'rgba(239, 68, 68, 0.05)',
          border: `1px solid ${result.is_dag ? 'rgba(34, 197, 94, 0.3)' : 'rgba(239, 68, 68, 0.3)'}`,
          padding: '20px', borderRadius: '16px', marginBottom: '32px', textAlign: 'center'
        }}>
          <div style={{ fontSize: '13px', textTransform: 'uppercase', letterSpacing: '0.05em', color: result.is_dag ? '#4ade80' : '#f87171', marginBottom: '8px' }}>Architecture Status</div>
          <div style={{ fontSize: '18px', fontWeight: '600', color: result.is_dag ? '#22c55e' : '#ef4444' }}>
            {result.is_dag ? '✓ Valid Directed Acyclic Graph' : '✗ Invalid (Cycle Detected)'}
          </div>
          <p style={{ margin: '8px 0 0', fontSize: '13px', color: '#94a3b8' }}>
            {result.is_dag 
              ? 'The pipeline flows sequentially without any infinite loops.' 
              : 'The pipeline contains a feedback loop which prevents sequential execution.'}
          </p>
        </div>

        <button 
          onClick={onClose}
          style={{
            background: 'linear-gradient(to right, #38bdf8, #818cf8)', color: '#fff', border: 'none',
            padding: '16px 24px', borderRadius: '12px', fontSize: '16px', fontWeight: '600',
            cursor: 'pointer', width: '100%', boxShadow: '0 4px 14px rgba(56, 189, 248, 0.3)',
            transition: 'transform 0.1s'
          }}
          onMouseDown={e => e.currentTarget.style.transform = 'scale(0.98)'}
          onMouseUp={e => e.currentTarget.style.transform = 'scale(1)'}
          onMouseLeave={e => e.currentTarget.style.transform = 'scale(1)'}
        >
          Close Report
        </button>
      </motion.div>
    </div>,
    document.body
  );
};

export const SubmitButton = () => {
  const nodes = useStore((state) => state.nodes);
  const edges = useStore((state) => state.edges);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [details, setDetails] = useState(null);

  const handleSubmit = async () => {
    setLoading(true);

    try {
      const response = await fetch('/pipelines/parse', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ nodes, edges }),
      });

      if (!response.ok) {
        throw new Error('Failed to validate pipeline');
      }

      const data = await response.json();
      
      // Calculate extra details on the frontend to keep the backend API simple
      const nodeTypes = nodes.reduce((acc, node) => {
        const type = node.data?.nodeType || node.type || 'unknown';
        acc[type] = (acc[type] || 0) + 1;
        return acc;
      }, {});

      setDetails({ nodeTypes });
      setResult(data);
      
    } catch (error) {
      // Silently handle error as per clean console requirements
      alert('An error occurred while validating the pipeline. Please check if the backend is running.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
        <button 
          type="submit" 
          onClick={handleSubmit} 
          disabled={loading}
          style={{
            background: 'linear-gradient(135deg, #38bdf8 0%, #818cf8 100%)',
            color: 'white',
            border: 'none',
            padding: '12px 24px',
            borderRadius: '8px',
            fontWeight: 'bold',
            fontSize: '15px',
            cursor: loading ? 'not-allowed' : 'pointer',
            opacity: loading ? 0.7 : 1,
            boxShadow: '0 4px 14px rgba(56, 189, 248, 0.3)'
          }}
        >
          {loading ? 'Validating...' : 'Validate Pipeline'}
        </button>
      </div>

      <AnimatePresence>
        {result && (
          <ReportCardModal result={result} details={details} onClose={() => setResult(null)} />
        )}
      </AnimatePresence>
    </>
  );
};
