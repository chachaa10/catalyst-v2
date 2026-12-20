const browserOf = (userAgent: string) => {
  if (/\bEdg\//u.test(userAgent)) {
    return "Edge";
  }

  if (/\bOPR\//u.test(userAgent)) {
    return "Opera";
  }

  if (/\bFirefox\//u.test(userAgent)) {
    return "Firefox";
  }

  if (/\b(?:HeadlessChrome|Chromium)\//u.test(userAgent)) {
    return "Chrome";
  }

  if (/\bChrome\//u.test(userAgent)) {
    return "Chrome";
  }

  if (/\bSafari\//u.test(userAgent)) {
    return "Safari";
  }

  return null;
};

const platformOf = (userAgent: string) => {
  if (/Android/u.test(userAgent)) {
    return "Android";
  }

  if (/iPhone|iPad|iPod/u.test(userAgent)) {
    return "iOS";
  }

  if (/Windows/u.test(userAgent)) {
    return "Windows";
  }

  if (/Mac OS X|Macintosh/u.test(userAgent)) {
    return "macOS";
  }

  if (/Linux/u.test(userAgent)) {
    return "Linux";
  }

  return null;
};

export const deviceLabel = (userAgent: string | null) => {
  if (userAgent === null || userAgent.trim().length === 0) {
    return "Unknown device";
  }

  const browser = browserOf(userAgent);
  const platform = platformOf(userAgent);

  if (browser !== null && platform !== null) {
    return `${browser} on ${platform}`;
  }

  if (browser !== null) {
    return browser;
  }

  if (platform !== null) {
    return platform;
  }

  return "Browser session";
};
