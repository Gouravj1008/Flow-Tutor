import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';
import { segmentTemplate } from './variableParser';

const MIN_WIDTH = 300;
const MAX_WIDTH = 460;
const MIN_EDITOR_HEIGHT = 88;
const MAX_EDITOR_HEIGHT = 320;

export const HighlightedTemplateEditor = ({ value, onChange, onResize, color }) => {
  const textareaRef = useRef(null);
  const mirrorRef = useRef(null);

  const measure = useCallback(() => {
    const textarea = textareaRef.current;
    const mirror = mirrorRef.current;
    if (!textarea || !mirror) return;

    textarea.style.height = 'auto';
    const contentHeight = Math.min(
      MAX_EDITOR_HEIGHT,
      Math.max(MIN_EDITOR_HEIGHT, textarea.scrollHeight)
    );
    textarea.style.height = `${contentHeight}px`;

    const lines = value.split('\n');
    const longestLine = lines.reduce((max, line) => Math.max(max, line.length), 0);
    const estimatedWidth = Math.min(
      MAX_WIDTH,
      Math.max(MIN_WIDTH, longestLine * 7.4 + 48)
    );

    onResize?.({ width: estimatedWidth, editorHeight: contentHeight });
  }, [value, onResize]);

  useLayoutEffect(() => {
    measure();
  }, [measure]);

  useEffect(() => {
    const handle = () => measure();
    window.addEventListener('resize', handle);
    return () => window.removeEventListener('resize', handle);
  }, [measure]);

  const syncHighlightScroll = useCallback((event) => {
    const mirror = mirrorRef.current;
    if (!mirror) return;

    mirror.scrollTop = event.currentTarget.scrollTop;
    mirror.scrollLeft = event.currentTarget.scrollLeft;
  }, []);

  const segments = segmentTemplate(value);

  return (
    <div className="prompt-template-editor" style={{ '--node-color': color }}>
      <div className="prompt-editor-stack">
        <div ref={mirrorRef} className="prompt-highlight-layer" aria-hidden="true">
          {segments.length ? (
            segments.map((segment, index) =>
              segment.type === 'variable' ? (
                <mark key={index} className="prompt-variable-token">
                  {segment.value}
                </mark>
              ) : segment.type === 'invalid' ? (
                <mark key={index} className="prompt-variable-invalid">
                  {segment.value}
                </mark>
              ) : (
                <span key={index}>{segment.value}</span>
              )
            )
          ) : (
            <span className="prompt-placeholder">Type your prompt template…</span>
          )}
        </div>
        <textarea
          ref={textareaRef}
          className="prompt-template-textarea"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onScroll={syncHighlightScroll}
          spellCheck={false}
          placeholder="Hello {{customerName}}, your order {{orderId}} has shipped."
        />
      </div>
      <p className="prompt-syntax-hint">
        Use <code>{'{{ variableName }}'}</code> to declare workflow inputs
      </p>
    </div>
  );
};

export { MIN_WIDTH, MAX_WIDTH, MIN_EDITOR_HEIGHT };
