export function jiraText(node) {
  if (typeof node === 'string') return node;
  if (!node || typeof node !== 'object') return '';
  if (node.type === 'text') return typeof node.text === 'string' ? node.text : '';
  if (['inlineCard', 'blockCard', 'embedCard'].includes(node.type)) return typeof node.attrs?.url === 'string' ? node.attrs.url : '';
  if (node.type === 'mention') return typeof node.attrs?.text === 'string' ? node.attrs.text : '';
  if (node.type === 'emoji') return typeof node.attrs?.text === 'string' ? node.attrs.text : '';
  if (node.type === 'hardBreak') return '\n';
  const children = Array.isArray(node.content) ? node.content : [];
  const content = children.map(jiraText);
  if (node.type === 'heading') return '# ' + content.join('');
  if (node.type === 'listItem' || node.type === 'taskItem') return '- ' + content.join('\n');
  return content.join(['paragraph', 'codeBlock'].includes(node.type) ? '' : node.type === 'tableRow' ? ' | ' : '\n');
}

export function issueDocument(fields, acceptanceField) {
  const description = jiraText(fields?.description);
  const acceptance = acceptanceField ? jiraText(fields?.[acceptanceField]) : '';
  return [description, acceptance && `# Acceptance criteria\n${acceptance}`].filter(Boolean).join('\n\n');
}

function adfLinks(node) {
  if (!node || typeof node !== 'object') return [];
  const marks = Array.isArray(node.marks) ? node.marks : [];
  const children = Array.isArray(node.content) ? node.content : [];
  return [
    ...marks.filter(mark => mark?.type === 'link').map(mark => mark.attrs?.href),
    ...(['inlineCard', 'blockCard', 'embedCard'].includes(node.type) ? [node.attrs?.url] : []),
    ...children.flatMap(adfLinks),
  ];
}

export function confluenceLinks(remoteLinks, description, siteUrl) {
  if (!siteUrl) return [];
  const candidates = [
    ...(Array.isArray(remoteLinks) ? remoteLinks : []).map(link => link?.object?.url),
    ...adfLinks(description),
    ...(jiraText(description).match(/https:\/\/[^\s<>"')]+/g) || []),
  ];
  const urls = new Set();
  for (const value of candidates) {
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && url.origin === new URL(siteUrl).origin &&
        !url.username && !url.password && /^\/wiki\/(?:spaces\/[^/]+\/pages\/\d+(?:\/|$)|pages\/viewpage\.action$)/.test(url.pathname)) {
        urls.add(url.href);
      }
    } catch {
      // An invalid or relative remote link is outside the supported page forms.
    }
  }
  return [...urls];
}
