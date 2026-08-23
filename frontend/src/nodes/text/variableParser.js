const JS_IDENTIFIER = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/;

const TEMPLATE_TOKEN = /\{\{\s*([^{}]+?)\s*\}\}/g;

export const isValidJsIdentifier = (name) => JS_IDENTIFIER.test(name);

// Extract unique valid variable names from template text
export const parseTemplateVariables = (text) => {
  if (!text) return [];
  const variables = new Set();
  let match;
  while ((match = TEMPLATE_TOKEN.exec(text)) !== null) {
    const raw = match[1].trim();
    if (isValidJsIdentifier(raw)) {
      variables.add(raw);
    }
  }
  return Array.from(variables);
};

// Segment the template string into text, valid variables, and invalid variables
export const segmentTemplate = (text) => {
  if (!text) return [];

  const segments = [];
  let lastIndex = 0;
  let match;

  TEMPLATE_TOKEN.lastIndex = 0;

  while ((match = TEMPLATE_TOKEN.exec(text)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: text.slice(lastIndex, match.index) });
    }

    const raw = match[1].trim();
    const type = isValidJsIdentifier(raw) ? 'variable' : 'invalid';
    segments.push({ type, value: match[0] });

    lastIndex = TEMPLATE_TOKEN.lastIndex;
  }

  if (lastIndex < text.length) {
    segments.push({ type: 'text', value: text.slice(lastIndex) });
  }

  return segments;
};
