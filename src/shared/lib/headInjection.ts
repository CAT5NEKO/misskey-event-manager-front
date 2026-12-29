const MANAGED_PATTERNS: RegExp[] = [
  /<title>[\s\S]*?<\/title>/gi,
  /<meta\s+[^>]*property="og:[^"]*"[^>]*>/gi,
  /<meta\s+[^>]*name="(?:twitter:card|description|theme-color|app-logo|app-accent)"[^>]*>/gi,
  /<link\s+[^>]*rel="(?:icon|apple-touch-icon|manifest|preload)"[^>]*>/gi,
  /<link\s+[^>]*href="\/branding\/theme\.css[^"]*"[^>]*>/gi,
];

export function injectHead(html: string, fragment: string): string {
  let cleaned = html;
  for (const pattern of MANAGED_PATTERNS) {
    cleaned = cleaned.replace(pattern, '');
  }
  const headIndex = cleaned.toLowerCase().indexOf('</head>');
  if (headIndex >= 0) {
    return cleaned.slice(0, headIndex) + fragment + '\n' + cleaned.slice(headIndex);
  }
  return fragment + cleaned;
}
