// Which field gives a list card its caption: the configured `itemLabelField`, else the first text
// field (type `normal`) in field order. No dataset-specific field name is assumed.

function byOrder([, a], [, b]) {
  return (a?.order || 0) - (b?.order || 0)
}

export function resolveCaptionFieldKey(fields, itemLabelField = '') {
  const configured = String(itemLabelField || '').trim()
  if (configured) return configured
  const firstTextField = Object.entries(fields || {})
    .sort(byOrder)
    .find(([, config]) => config?.type === 'normal')
  return firstTextField ? firstTextField[0] : ''
}
