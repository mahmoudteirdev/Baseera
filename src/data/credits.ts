/** Developer credits, contact links, and store-safe support messaging for Baseerah. */
export const DEVELOPER_INFO = {
  name: 'Mahmoud Abu Teir',
  arabicTitle: 'تطوير وبرمجة',
  email: 'mahmoudteirdev@gmail.com',
  githubUrl: 'https://github.com/mahmoudteirdev/Baseera',
  supportSubject: 'دعم والمساهمة في تطبيق بصيرة',
  supportBody: 'السلام عليكم ورحمة الله،\nأرغب في المساهمة ودعم استمرار تطبيق بصيرة:\n',
} as const;

/** Build a URL-encoded `mailto:` URI for contacting or supporting the developer. */
export function developerMailtoUrl(includeSupportTemplate = true): string {
  if (!includeSupportTemplate) return `mailto:${DEVELOPER_INFO.email}`;
  const subject = encodeURIComponent(DEVELOPER_INFO.supportSubject);
  const body = encodeURIComponent(DEVELOPER_INFO.supportBody);
  return `mailto:${DEVELOPER_INFO.email}?subject=${subject}&body=${body}`;
}
