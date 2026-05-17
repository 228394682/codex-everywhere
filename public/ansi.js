const ansiColors = {
  30: '#414868',
  31: '#f7768e',
  32: '#9ece6a',
  33: '#e0af68',
  34: '#7aa2f7',
  35: '#bb9af7',
  36: '#7dcfff',
  37: '#c0caf5',
  90: '#565f89',
  91: '#ff9e9e',
  92: '#9ece6a',
  93: '#ffc777',
  94: '#7aa2f7',
  95: '#bb9af7',
  96: '#7dcfff',
  97: '#ffffff'
};

const escapeHtml = (value) =>
  value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');

const styleToString = (style) => {
  const parts = [];
  if (style.color) parts.push(`color: ${style.color}`);
  if (style.fontWeight) parts.push(`font-weight: ${style.fontWeight}`);
  return parts.join('; ');
};

export function ansiToHtml(value = '') {
  let html = '';
  let index = 0;
  let style = {};
  let open = false;
  const pattern = /\x1b\[([0-9;]*)m/g;

  const closeSpan = () => {
    if (!open) return;
    html += '</span>';
    open = false;
  };

  const openSpan = () => {
    const styleText = styleToString(style);
    if (!styleText) return;
    html += `<span style="${styleText}">`;
    open = true;
  };

  const appendText = (text) => {
    if (!text) return;
    openSpan();
    html += escapeHtml(text);
  };

  for (const match of value.matchAll(pattern)) {
    appendText(value.slice(index, match.index));
    closeSpan();

    const codes = (match[1] || '0').split(';').map((code) => Number.parseInt(code || '0', 10));
    for (const code of codes) {
      if (code === 0) style = {};
      if (code === 1) style.fontWeight = '700';
      if (code === 22) delete style.fontWeight;
      if (code === 39) delete style.color;
      if (ansiColors[code]) style.color = ansiColors[code];
    }
    index = match.index + match[0].length;
  }

  appendText(value.slice(index));
  closeSpan();
  return html;
}
