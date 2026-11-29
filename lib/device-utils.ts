/**
 * @file lib/device-utils.ts
 * @description Device and User-Agent parser for active session tracking & PWA detection.
 */

export interface ParsedDeviceInfo {
  deviceName: string;
  os: string;
  browser: string;
  deviceType: "desktop" | "mobile" | "tablet";
}

export function parseUserAgent(uaString: string, isPwa = false): ParsedDeviceInfo {
  const ua = uaString || "";

  // 1. Operating System Detection
  let os = "Unknown OS";
  if (/windows phone/i.test(ua)) {
    os = "Windows Phone";
  } else if (/windows nt 10\.0/i.test(ua)) {
    os = "Windows 10/11";
  } else if (/windows nt 6\.3/i.test(ua)) {
    os = "Windows 8.1";
  } else if (/windows nt 6\.2/i.test(ua)) {
    os = "Windows 8";
  } else if (/windows nt 6\.1/i.test(ua)) {
    os = "Windows 7";
  } else if (/windows/i.test(ua)) {
    os = "Windows";
  } else if (/android/i.test(ua)) {
    const match = ua.match(/Android\s([0-9.]+)/i);
    os = match ? `Android ${match[1]}` : "Android";
  } else if (/iphone/i.test(ua)) {
    const match = ua.match(/OS\s([0-9_]+)/i);
    os = match ? `iOS ${match[1].replace(/_/g, ".")}` : "iOS (iPhone)";
  } else if (/ipad/i.test(ua)) {
    const match = ua.match(/OS\s([0-9_]+)/i);
    os = match ? `iPadOS ${match[1].replace(/_/g, ".")}` : "iPadOS";
  } else if (/macintosh|mac os x/i.test(ua)) {
    os = "macOS";
  } else if (/linux/i.test(ua)) {
    os = "Linux";
  } else if (/cros/i.test(ua)) {
    os = "ChromeOS";
  }

  // 2. Device Form-Factor
  let deviceType: "desktop" | "mobile" | "tablet" = "desktop";
  if (/tablet|ipad/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua))) {
    deviceType = "tablet";
  } else if (/mobile|iphone|ipod|android/i.test(ua)) {
    deviceType = "mobile";
  }

  // 3. Browser Engine Detection
  let browser = "Web Browser";
  if (/edg\//i.test(ua)) {
    const match = ua.match(/Edg\/([0-9]+)/i);
    browser = match ? `Edge ${match[1]}` : "Microsoft Edge";
  } else if (/opr\/|opera/i.test(ua)) {
    browser = "Opera";
  } else if (/chrome|crios/i.test(ua) && !/edg/i.test(ua)) {
    const match = ua.match(/(?:Chrome|CriOS)\/([0-9]+)/i);
    browser = match ? `Chrome ${match[1]}` : "Google Chrome";
  } else if (/firefox|fxios/i.test(ua)) {
    const match = ua.match(/(?:Firefox|FxiOS)\/([0-9]+)/i);
    browser = match ? `Firefox ${match[1]}` : "Mozilla Firefox";
  } else if (/safari/i.test(ua) && !/chrome/i.test(ua)) {
    const match = ua.match(/Version\/([0-9]+)/i);
    browser = match ? `Safari ${match[1]}` : "Apple Safari";
  }

  // 4. Human-Readable Device Label
  let deviceName = `${os} Device`;
  if (deviceType === "mobile") {
    deviceName = /iphone/i.test(ua) ? "Apple iPhone" : `${os} Smartphone`;
  } else if (deviceType === "tablet") {
    deviceName = /ipad/i.test(ua) ? "Apple iPad" : `${os} Tablet`;
  } else {
    deviceName = os.includes("Windows")
      ? "Windows PC"
      : os.includes("macOS")
      ? "Mac Computer"
      : `${os} Workstation`;
  }

  if (isPwa) {
    deviceName += " (Installed App)";
  }

  return { deviceName, os, browser, deviceType };
}
